"""Ragasaan Purchase Order | Streamlit + Cloudflare D1/Worker Backend.

Run with: streamlit run app.py
All purchasing records and calculations are handled via the live Cloudflare Worker API.
"""
from __future__ import annotations
from collections import defaultdict
import os
from datetime import datetime
from io import BytesIO
import json
import base64
from html import escape as html_escape
from ui_theme import inject_theme, hero, category_caption, page_heading
from recipe_book_view import render_recipe_table, valid_https_image
from recipe_management import render_recipe_management
from purchase_preview import document_preview_html
from logo_store import load_default_logo, save_logo, clear_logo, saved_logo_path
from cloud_storage import fetch_cloud_logo, save_cloud_logo, clear_cloud_logo
from recipe_images import (IMAGE_COLUMNS, image_record, suggested_image, upsert_image_record, verify_upload)
from persistent_images import PersistentImages
from recipe_thumbnail import RECIPE_IMAGE_PX, crop_thumbnail, safe_thumbnail_html
from po_word import create_docx
from po_v35_features import (recipe_only_role, split_recipe_ingredients,
    initial_alcohol_categories, grouped_preview_rows, inventory_items_for_source)
from po_auth import authenticate, password_hash
import hashlib
import hmac
import math
from zoneinfo import ZoneInfo
import urllib.request

import pandas as pd
import streamlit as st
from docx import Document
from docx.shared import Inches, Pt

from po_logic import (MEALS, ingredient_index, table_to_records,
                      parse_recipe_matrix, number, identifier, verify_recipe_ids)
from po_v2_logic import category_label
from po_v34_features import purchase_category, is_alcohol_master, omit_alcohol_recipe_ingredients
from calculation_guide import RULE_GROUPS, describe_rule_rows, describe_alcohol_rows, describe_recipe_master, variables_from_master
from startup_repair import plan_price_basis_repair
from po_v3_logic import (SOURCE_CHOICES, pack_factor, purchase_unit, master_case_size,
                         migrate_rules, calculate_meal_detail, recipe_demand, alcohol_demand,
                         order_from_demand, pivot_meals)
from sheet_store import GitHubStore, credentials_from_secrets

st.set_page_config(page_title="Ragasaan | Purchase Order", page_icon="🍸", layout="wide",
                   initial_sidebar_state="expanded")

# Cloudflare Live Worker Configuration
CLOUDFLARE_WORKER_URL = "https://ragasaan-po-live.arunkumarnkl.workers.dev"

def fetch_cloudflare_ingredients():
    """Fetches the normalized master catalog from Cloudflare D1 via Worker API."""
    try:
        req = urllib.request.Request(f"{CLOUDFLARE_WORKER_URL}/api/ingredients", method="GET")
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("ingredients", [])
    except Exception:
        return []

def calculate_po_via_cloudflare(demands):
    """Sends meal/drink demands to Cloudflare Worker for uniform case/bottle calculation."""
    try:
        req = urllib.request.Request(
            f"{CLOUDFLARE_WORKER_URL}/api/calculate-po",
            data=json.dumps({"demands": demands}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        return {"success": False, "error": str(exc)}

# An explicit mode selector supplements the browser/system dark-mode preference.
theme_mode = st.sidebar.selectbox("Appearance", ["Auto", "Light", "Dark"], index=0,
                                  key="ragasaan_appearance", help="Auto follows your browser/system theme")
inject_theme(theme_mode)

SHEET_NAMES={"users":"Users","ingredients":"Ingredients","recipe":"Recipe",
             "vendors":"Vendor Data","venue":"Venue","contacts":"Contacts",
             "rules":"PO_Rules","alcohol":"PO_Alcohol_Matrix","notes":"PO_Recipe_Notes",
             "settings":"PO_Settings","prices":"PO_Supplier_Prices", "images":"PO_Recipe_Images"}
RULE_COLUMNS=["rule_id","meal","group","package","ingredient_id","formula","enabled","quantity_basis"]
ALCOHOL_REQUIRED_COLUMNS=["code","category","service","bottles_per_guide_unit","guide_unit"]
PRICE_COLUMNS=["Source","ingredient_id","net_price","price_basis","updated_at"]
NOTE_COLUMNS=["recipe_name","remarks","garnish_notes"]


@st.cache_data(ttl=86400, show_spinner=False)
def recipe_suggestion(name, category):
    return suggested_image(name, category)


def secrets_value(name,default=None):
    try:return st.secrets.get(name,default)
    except (FileNotFoundError, OSError, KeyError):return default


# GitHub credentials are server-side Streamlit Secrets (never browser uploads).
CLOUD_MODE = True

@st.cache_resource(show_spinner=False)
def connect_github(repo,branch,token):
    return GitHubStore(repo,token,branch)

@st.cache_data(ttl=60,show_spinner=False)
def read_grid(_store,title,refresh):
    return _store.read(title)


def grid(title):
    return read_grid(st.session_state.store,title,st.session_state.get("refresh_count",0))


def records(title):return table_to_records(grid(title))


def refresh():
    st.session_state.refresh_count=st.session_state.get("refresh_count",0)+1
    read_grid.clear()


def after_save(message):
    refresh();st.toast(message,icon="✅");st.rerun()


def admin():return str(st.session_state.get("role","")).strip().casefold()=="admin"


def load_app_data():
    ingredient_grid=grid(SHEET_NAMES['ingredients'])
    ingredient_rows=table_to_records(ingredient_grid)
    if not ingredient_rows:raise ValueError('Ingredients master is missing or empty')
    live_headers=[str(c).strip() for c in ingredient_grid[0]]
    if 'price_basis' not in live_headers:
        raise ValueError('Ingredients is missing the required price_basis column (Pack or Single). '
                         'Use Repair Ingredients price_basis on this setup screen; no other columns need replacing.')
    ingredients=ingredient_index(ingredient_rows)
    invalid_basis=[iid for iid,item in ingredients.items()
                   if str(item.get('price_basis','')).strip().title() not in ('Pack','Single')]
    if invalid_basis:
        raise ValueError(f'Ingredients has {len(invalid_basis)} missing/invalid price_basis values, '
                         f'including ID {invalid_basis[0]}. Use Repair Ingredients price_basis below.')
    for iid,item in ingredients.items():
        if number(item.get('case size'))<=0 or number(item.get('Bottle Size'))<=0:
            raise ValueError(f'Ingredients ID {iid}: Bottle Size and case size must be positive')
    recipe_matrix=grid(SHEET_NAMES['recipe'])
    recipes,issues=parse_recipe_matrix(recipe_matrix,ingredients)
    raw_rules=records(SHEET_NAMES['rules'])
    raw_matrix=records(SHEET_NAMES['alcohol'])
    raw_settings=records(SHEET_NAMES['settings'])
    if not raw_rules or not raw_matrix or not raw_settings:
        missing=[x for x,v in [('PO_Rules',raw_rules),('PO_Alcohol_Matrix',raw_matrix),('PO_Settings',raw_settings)] if not v]
        raise ValueError('Missing required GitHub: '+', '.join(missing)+'. Admin must sync the revised workbook.')
    rules=migrate_rules(raw_rules)
    for r in raw_matrix:
        if number(r.get('bottles_per_guide_unit'))<=0:
            raise ValueError(f"Alcohol matrix {r.get('code')} has no bottles_per_guide_unit")
    settings={str(r.get('Setting','')).strip():str(r.get('Value','')).strip() for r in raw_settings}
    prices={}
    for row in records(SHEET_NAMES['prices']):
        src=str(row.get('Source','')).strip().casefold()
        iid=identifier(row.get('ingredient_id'))
        if src and iid and str(row.get('net_price','')).strip()!='':
            prices[(src,iid)]=row
    return ingredients,recipes,issues,rules,raw_matrix,recipe_matrix,settings,prices

def compact_columns(frame, overrides=None):
    cfg={}
    for c in frame.columns:
        name=str(c)
        if name in ('_key','row','col'):
            cfg[name]=None
        elif pd.api.types.is_numeric_dtype(frame[c]):
            cfg[name]=st.column_config.NumberColumn(width=72)
        elif name.casefold() in ('formula','ingredient','ingredient name','item','remarks','name'):
            cfg[name]=st.column_config.TextColumn(width=200 if name.lower()!='formula' else 150)
        elif name.casefold() in ('category','source','wine service','service'):
            cfg[name]=st.column_config.TextColumn(width=108)
        else:
            cfg[name]=st.column_config.TextColumn(width=86)
    cfg.update(overrides or {})
    return cfg


def editor_table(title,display_title,headers,help_text=""):
    st.subheader(display_title)
    if help_text:st.caption(help_text)
    original=records(title)
    if not original:
        st.info("No rows currently found in this sheet.")
    source=pd.DataFrame(original,columns=headers)
    edited=st.data_editor(source,num_rows="dynamic",use_container_width=True,hide_index=True,
                          column_config=compact_columns(source),key="editor_"+title)
    if st.button("Save to GitHub",key="save_"+title,type="primary"):
        if not st.session_state.store.writable:
            st.error("Connect GitHub to save. The Excel preview is read-only.");return
        cleaned=[]
        for r in edited.fillna("").to_dict("records"):
            if any(str(v).strip() for v in r.values()):cleaned.append(r)
        st.session_state.store.save_table(title,cleaned,headers)
        after_save(display_title+" saved")


def form_number(label,key,default=0,min_value=0.0,step=1.0):
    if key not in st.session_state:st.session_state[key]=default
    return st.number_input(label,min_value=min_value,step=step,key=key)


def lookup_select(label, rows, name_field, key):
    options=[""]+[str(r.get(name_field,"")) for r in rows if r.get(name_field)]
    name=st.selectbox(label,options,key=key)
    return next((r for r in rows if str(r.get(name_field,""))==name),{})


# Private GitHub is the only runtime database and asset store.
if "store" not in st.session_state:
    github_cfg = credentials_from_secrets(st.secrets)
    if not github_cfg:
        st.error("GitHub connection not configured. Set github_repo and github_token in "
                 "Streamlit Community Cloud → App settings → Secrets.")
        st.stop()
    try:
        connected = connect_github(github_cfg['repo'],github_cfg['branch'],github_cfg['token'])
        if not connected.read(SHEET_NAMES['users']):
            raise ValueError('database/users.json is missing or empty. Upload the included database folder.')
        st.session_state.store=connected
    except Exception as exc:
        st.error(f"Cannot load private GitHub database: {exc}")
        st.stop()

store=st.session_state.store
with st.sidebar:
    st.markdown('### 🍸 Ragasaan PO')
    st.caption('🟢 GitHub · Private data repository')
    if st.button('Refresh GitHub data',use_container_width=True):
        refresh();st.rerun()

if not st.session_state.get("username"):
    st.title("Sign in")
    st.caption("User accounts are stored as password hashes in your private GitHub repository.")
    with st.form("login_form"):
        uname=st.text_input("Username")
        pwd=st.text_input("Password",type="password")
        submitted=st.form_submit_button("Log in",type="primary")
    if submitted:
        login_users=records(SHEET_NAMES["users"])
        bootstrap_name=str(secrets_value('bootstrap_admin_username','')).strip()
        bootstrap_hash=str(secrets_value('bootstrap_admin_password_hash','')).strip()
        if bootstrap_name and bootstrap_hash.startswith('pbkdf2_sha256$'):
            login_users=login_users+[{'username':bootstrap_name,'password':bootstrap_hash,'role':'Admin'}]
        user=authenticate(uname,pwd,login_users)
        if not user:st.error("Incorrect username or password")
        else:
            st.session_state.username=str(user["username"])
            st.session_state.role=str(user.get("role", "Standard user"))
            st.rerun()
    st.stop()

with st.sidebar:
    st.success(f"{st.session_state.username} · {st.session_state.role}")
    if st.button("Log out",use_container_width=True):
        for k in ("username","role","meal_overrides","garnish_overrides"):st.session_state.pop(k,None)
        st.rerun()

try:
    ingredients, recipes, recipe_issues, rules, alcohol_matrix, recipe_matrix, po_settings, supplier_prices=load_app_data()
except Exception as exc:
    st.error(f"The main tabs cannot open because some required GitHub data is incomplete: {exc}")
    st.stop()

by_name={r["name"]:r for r in recipes}
with st.sidebar:
    st.caption(f"{len(ingredients)} ingredients · {len(recipes)} recipes")

bartender_view = recipe_only_role(st.session_state.get('role'))
hero(st.session_state.get('username'),st.session_state.get('role'))
if bartender_view:
    page_recipe=st.container()
else:
    page_recipe,page_calc,page_po,page_admin=st.tabs([
        "📒 Recipe Book", "🧮 Calculation",
        "🛒 Purchase Order", "⚙️ Admin Settings"])

# -------- Recipe Book --------
with page_recipe:
    page_heading('Recipe Book', 'Browse all recipes by category · Read-only catalogue')
    category_caption('Category-wise catalogue', '📒')
    filter_col, cat_col, size_col = st.columns([1.6,1.0,.8],gap='small')
    with filter_col:
        filter_text=st.text_input('Search drinks or ingredients',placeholder='Search by drink, ingredient, or ID',
                                  key='recipe_catalogue_search_v36')
    categories=sorted({str(r.get('category') or 'Uncategorised') for r in recipes},key=str.casefold)
    with cat_col:
        category_filter=st.selectbox('Recipe category',['All categories']+categories,
                                      key='recipe_catalogue_category_v36')
    with size_col:
        rows_choice=st.selectbox('Rows per page',[24,48,'All'],key='recipe_catalogue_pagesize_v36')
    selected=[]
    search=filter_text.strip().casefold()
    for rec in recipes:
        if category_filter!='All categories' and str(rec.get('category'))!=category_filter:continue
        if search and not (search in str(rec.get('name','')).casefold()
          or search in str(rec.get('category','')).casefold()
          or any(search in str(it.get('name','')).casefold() or search==str(it.get('ingredient_id','')).casefold()
                  for it in rec.get('ingredients',[]))):
            continue
        selected.append(rec)
    selected.sort(key=lambda r:(str(r.get('category','')).casefold(),str(r.get('name','')).casefold()))
    page_size=len(selected) or 1 if rows_choice=='All' else int(rows_choice)
    pages=max(1,math.ceil(len(selected)/page_size))
    page_num=1
    if pages>1:
        prev,nav=st.columns([2.4,1],gap='small')
        with nav:
            page_num=st.number_input('Page',min_value=1,max_value=pages,value=1,step=1,
                                     key=f'recipe_cat_page_{category_filter}_{rows_choice}')
    visible=selected[(page_num-1)*page_size:page_num*page_size]
    st.markdown('<div class="rag-summary"><div class="rag-stat"><strong>'+
        str(len(recipes))+'</strong> total recipes</div><div class="rag-stat"><strong>'+
        str(len(categories))+'</strong> categories</div><div class="rag-stat">Showing <strong>'+
        str(len(visible))+'</strong> matching recipes'+(f' · page {page_num}/{pages}' if pages>1 else '')+
        '</div><div class="rag-stat">Read-only · Edit in Admin Settings</div></div>',unsafe_allow_html=True)
    suggest_online=st.toggle('Show recommended Wikimedia Commons images for missing photos',value=False,
        key='recipe_catalogue_suggestions_v36')
    image_rows=records(SHEET_NAMES['images'])
    note_rows=records(SHEET_NAMES['notes'])
    saved_index={str(r.get('recipe_name','')).strip().casefold():r for r in image_rows}
    note_index={str(r.get('recipe_name','')).strip().casefold():r for r in note_rows}
    image_urls={}
    st.session_state.setdefault('recipe_drive_cache_v36',{})
    drive_cache=st.session_state.recipe_drive_cache_v36
    for rec in visible:
        name=rec['name'];override=saved_index.get(name.casefold(),{})
        external=valid_https_image(override.get('image_url',''))
        if external:
            image_urls[name]=external
        elif override.get('drive_file_id') and getattr(store,'credentials',None):
            file_id=str(override['drive_file_id'])
            if file_id not in drive_cache:
                try:
                    buf=BytesIO()
                    thumb=crop_thumbnail(PersistentImages(store.credentials,bucket='' ).read(file_id))
                    thumb.save(buf,format='PNG')
                    drive_cache[file_id]='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode('ascii')
                except Exception:
                    drive_cache[file_id]=''
            if drive_cache[file_id]:image_urls[name]=drive_cache[file_id]
        elif suggest_online:
            suggested=recipe_suggestion(name,rec['category'])
            if suggested and valid_https_image(suggested.get('url','')):
                image_urls[name]=suggested['url']
    st.markdown(render_recipe_table(visible,image_urls,
        {r['name']:note_index.get(r['name'].casefold(),{}) for r in visible}),
        unsafe_allow_html=True)

if bartender_view:
    st.stop()

# -------- Calculation --------
with page_calc:
    page_heading('Calculation', 'Guest planning, cocktail selection, alcohol and meal quantities')
    calc_left,calc_right=st.columns([1.4,1.6],gap='small')
    with calc_left:
        st.subheader('Guests & table planning')
        guests={};tables={}
        for meal in MEALS:
            c1,c2=st.columns(2,gap='small')
            with c1:
                guests[meal]=int(st.number_input(f'{meal} guests',min_value=0,step=1,key=f'gst_{meal}'))
            with c2:
                table_key=f'tbl_{meal}'
                auto=math.ceil(guests[meal]/number(po_settings['Tables_Per_Guests'])) if guests[meal] else 0
                previous=st.session_state.get('_auto_'+meal,None)
                if table_key not in st.session_state or (previous is not None and st.session_state[table_key]==previous):
                    st.session_state[table_key]=auto
                st.session_state['_auto_'+meal]=auto
                tables[meal]=int(st.number_input(f'{meal} tables',min_value=0,step=1,key=table_key))
        small_water=st.checkbox('Small water for breakfast/lunch',value=False,
            disabled=not(guests['Breakfast'] or guests['Lunch']))
        c1,c2=st.columns(2,gap='small')
        with c1:soft_package=st.selectbox('Soft drinks',["Regular","Glass","Canned"],disabled=guests['Dinner']==0)
        with c2:mixer_package=st.selectbox('Mixers',["Regular","Glass","Canned"],disabled=guests['Dinner']==0)
        juice_choices=sorted((str(i) for i,v in ingredients.items()
             if str(v.get('category','')).strip().casefold()=='juices'),
             key=lambda i:str(ingredients[i].get('item','')).casefold())
        juice_ids={}
        for meal in MEALS:
            if guests[meal] and juice_choices:
                preferred=identifier(po_settings.get(f'{meal}_Juice_ID',''))
                juice_ids[meal]=st.selectbox(f'{meal} table juice',juice_choices,
                    index=juice_choices.index(preferred) if preferred in juice_choices else 0,
                    format_func=lambda i:ingredients[i]['item'],key='juice_'+meal)
            else:juice_ids[meal]=identifier(po_settings.get(f'{meal}_Juice_ID',''))
        st.subheader('Select - Cocktail/Mocktail')
        chosen_recipes=[]
        for n in range(6):
            selector,amount=st.columns([4,1.05],gap='small')
            with selector:
                selected_name=st.selectbox(f'Drink {n+1}', ['']+list(by_name),
                    key=f'drink_{n}',label_visibility='collapsed',
                    format_func=lambda x:x if x else f'Drink {n+1} · Choose')
            with amount:
                servings=int(st.number_input(f'Qty {n+1}',min_value=0,max_value=999,step=1,
                    key=f'drink_qty_{n}',label_visibility='collapsed',help='Up to three digits'))
            if selected_name and servings:chosen_recipes.append((selected_name,servings))

    live_rules=rules
    meal_details,calc_issues=calculate_meal_detail(live_rules,ingredients,guests,tables,
        soft_package,mixer_package,juice_ids,small_water)

with calc_left:
    st.divider();st.subheader('Meal-wise Breakdown')
    pivot=pivot_meals(meal_details,ingredients)
    st.session_state.setdefault('meal_override_v3',{})
    meal_edits=st.session_state.meal_override_v3
    for r in pivot:
        for meal in MEALS:r[meal]=meal_edits.get((r['ID'],meal),r[meal])
        r['Total']=round(sum(number(r[meal]) for meal in MEALS),4)
    base_pivot=pivot_meals(meal_details,ingredients)
    sig=hashlib.sha256(repr([(r['ID'],r['Ingredient']) for r in pivot]).encode()).hexdigest()[:10]
    if True:
        editor=st.data_editor(pd.DataFrame(pivot,columns=['ID','Breakfast','Lunch','Dinner','Ingredient','Total','Unit']),
            hide_index=True,use_container_width=True,key=f'meal_v3_{sig}_{st.session_state.get("meal_reset_v3",0)}',
            disabled=['ID','Ingredient','Total','Unit'],column_config={
              'ID':None,
              'Ingredient':st.column_config.TextColumn(width=165),
              'Total':st.column_config.NumberColumn(width=65,format='%.2f'),
              **{m:st.column_config.NumberColumn(label=m[:2].upper(),min_value=0,step=.1,format='%.2f',width=60) for m in MEALS}})
    meal_final=[]
    by_auto={r['ID']:r for r in base_pivot}
    for rec in editor.to_dict('records'):
        iid=identifier(rec['ID']);m=ingredients[iid];factor=pack_factor(m)
        for meal in MEALS:
            q=number(rec.get(meal));auto=number(by_auto.get(iid,{}).get(meal))
            if abs(q-auto)>1e-8:meal_edits[(iid,meal)]=q
            else:meal_edits.pop((iid,meal),None)
            if q>0:meal_final.append({'Ingredient ID':iid,'Meal':meal,'base_units':q*factor})
    if st.button('Reset meal edits',key='reset_meals_v3'):
        st.session_state.meal_override_v3={}
        st.session_state.meal_reset_v3=st.session_state.get('meal_reset_v3',0)+1
        st.rerun()

def alcohol_choices(master, matrix):
    eligible={str(x.get('category','')).strip().casefold() for x in matrix}
    eligible.update({str(v.get('category','')).strip().casefold() for v in master.values() if category_label(v) in ('Wines','Beer','Spirits','Liqueur')})
    display={}
    for iid, m in master.items():
        cat=str(m.get('category','')).strip()
        if cat.casefold() not in eligible:
            continue
        grouped='Sparkling Wine / Champagne' if cat.casefold()=='prosecco' else cat
        display.setdefault(grouped,[]).append(iid)
    matrix_order=list(dict.fromkeys('Sparkling Wine / Champagne' if str(x.get('category','')).casefold()=='prosecco' else str(x.get('category','')) for x in matrix))
    ordered=[x for x in matrix_order if x in display]+sorted(set(display)-set(matrix_order))
    for cat in display:
        display[cat]=sorted(display[cat],key=lambda iid:str(master[iid].get('item','')).casefold())
    return ordered,display


def alcohol_services(category,matrix):
    guide_category=('Sparkling Wine / Champagne' if str(category).casefold()=='prosecco' else category)
    choices=list(dict.fromkeys(str(row.get('service','')).strip() for row in matrix
                               if str(row.get('category','')).strip().casefold()==guide_category.casefold()
                               and str(row.get('service','')).strip()))
    return choices or ['Bar']


with calc_right:
    st.subheader('Alcohol Package')
    include_alcohol=st.checkbox('Alcohol Package by Ragasaan?',value=False,
                                 disabled=guests['Dinner']==0,key='include_alcohol_v3')
    alcohol_raw={};alcohol_issues=[]
    if include_alcohol and guests['Dinner']:
        categories, category_items=alcohol_choices(ingredients,alcohol_matrix)
        if 'alcohol_rows_v32' not in st.session_state:
            starters=initial_alcohol_categories(categories,20)
            st.session_state.alcohol_rows_v32=list(range(1,len(starters)+1))
            st.session_state.alcohol_next_v32=len(st.session_state.alcohol_rows_v32)+1
            for rid,category in enumerate(starters,start=1):
                st.session_state[f'alcohol_cat_v32_{rid}']=category
        row_ids=st.session_state.alcohol_rows_v32
        chosen=[]
        for rid in row_ids:
            cat_key=f'alcohol_cat_v32_{rid}'; item_key=f'alcohol_item_v32_{rid}'
            cat=st.session_state.get(cat_key,'')
            previous=f'alcohol_prev_cat_v32_{rid}'
            if cat!=st.session_state.get(previous,cat):
                st.session_state.pop(item_key,None)
                st.session_state.pop(f'alcohol_override_v32_{rid}',None)
                st.session_state.pop(f'alcohol_service_v32_{rid}',None)
            st.session_state[previous]=cat
            allowed=category_items.get(cat,[])
            iid=str(st.session_state.get(item_key,'') or '')
            if iid not in allowed:
                st.session_state.pop(item_key,None)
                continue
            services=alcohol_services(cat,alcohol_matrix)
            service=st.session_state.get(f'alcohol_service_v32_{rid}',services[0])
            if service not in services:service=services[0]
            override=st.session_state.get(f'alcohol_override_v32_{rid}')
            chosen.append({'id':iid,'service':service,'override':override})
        alcohol_raw,alcohol_guide,alcohol_issues=alcohol_demand(chosen,alcohol_matrix,ingredients,guests['Dinner'],(number(po_settings['Alcohol_First_Variant_Share']),number(po_settings['Alcohol_Second_Variant_Share'])))
        summaries={str(x.get('ingredient_id')):x for x in alcohol_guide}
        headers=['Category','Ingredient','Service','Guide','Manual','Guide unit','']
        widths=[1.6,4.6,1.25,.72,1.05,1.15,.34]
        cols=st.columns(widths,gap='small')
        for col,heading in zip(cols,headers):
            with col:st.markdown(f'<div style="font-size:.71rem;font-weight:600;line-height:1.1;white-space:normal">{heading}</div>',unsafe_allow_html=True)
        removed_id=None
        for rid in row_ids:
            cols=st.columns(widths,gap='small')
            with cols[0]:
                cat=st.selectbox('Category',['']+categories,key=f'alcohol_cat_v32_{rid}',
                                 label_visibility='collapsed',format_func=lambda x:x or 'Select category')
            ids=category_items.get(cat,[])
            item_key=f'alcohol_item_v32_{rid}'
            if st.session_state.get(item_key,'') not in ['']+ids:
                st.session_state.pop(item_key,None)
            with cols[1]:
                iid=st.selectbox('Ingredient',['']+ids,key=item_key,label_visibility='collapsed',
                                 format_func=lambda v:ingredients[v]['item'] if v else 'Select ingredient')
            services=alcohol_services(cat,alcohol_matrix)
            service_key=f'alcohol_service_v32_{rid}'
            if st.session_state.get(service_key) not in services:
                st.session_state.pop(service_key,None)
            with cols[2]:
                if len(services)>1:
                    st.selectbox('Service',services,key=service_key,label_visibility='collapsed')
                else:
                    st.markdown('<div style="padding-top:.48rem;font-size:.75rem">Bar</div>',unsafe_allow_html=True)
            summary=summaries.get(str(iid),{})
            with cols[3]:
                val=summary.get('Guide quantity')
                st.markdown(f'<div style="padding-top:.48rem;font-size:.79rem;text-align:right">{val:,.2f}</div>' if isinstance(val,(int,float)) else '—',unsafe_allow_html=True)
            with cols[4]:
                st.number_input('Manual quantity',min_value=0.,value=None,step=1.,format='%.1f',
                                key=f'alcohol_override_v32_{rid}',label_visibility='collapsed')
            with cols[5]:
                unit=str(summary.get('Guide unit','—'))
                st.markdown(f'<div style="padding-top:.48rem;font-size:.75rem">{unit}</div>',unsafe_allow_html=True)
            with cols[6]:
                if st.button('×',key=f'alcohol_remove_v32_{rid}',help='Remove alcohol row'):
                    removed_id=rid
        if removed_id is not None:
            st.session_state.alcohol_rows_v32=[x for x in row_ids if x!=removed_id]
            st.rerun()
        if st.button('＋ Add alcohol item',key='alcohol_add_row_v32'):
            rid=st.session_state.alcohol_next_v32
            st.session_state.alcohol_next_v32=rid+1
            st.session_state.alcohol_rows_v32.append(rid)
            st.rerun()
        for issue in alcohol_issues:st.warning(issue)

# -------- Purchase Order --------
with page_po:
    page_heading('Purchase Order', 'Source-wise purchasing preview and Word downloads')
    recipe_raw,cocktail_names,drink_issues=recipe_demand(chosen_recipes,by_name,ingredients)
    recipe_raw,cocktail_names,excluded_alcohol=omit_alcohol_recipe_ingredients(
        recipe_raw,cocktail_names,ingredients,alcohol_matrix,include_alcohol)
    if excluded_alcohol:
        st.info('Alcohol Package is disabled: cocktail alcoholic ingredients excluded: '+', '.join(sorted(set(excluded_alcohol))))
    st.subheader('Purchase Order — source-wise preview')
    st.session_state.setdefault('source_overrides_v3',{})
    st.session_state.setdefault('po_qty_overrides_v3',{})
    
    # ── Cloudflare Worker Integration for PO Calculation ──────────
    demands_payload = []
    for item in meal_final:
        iid = identifier(item['Ingredient ID'])
        if iid in ingredients:
            demands_payload.append({
                "ingredient_id": int(iid),
                "total_base_qty": number(item['base_units']),
                "rounding_mode": "CEIL"
            })
    for iid, qty in recipe_raw.items():
        if identifier(iid) in ingredients:
            demands_payload.append({
                "ingredient_id": int(identifier(iid)),
                "total_base_qty": number(qty),
                "rounding_mode": "CEIL"
            })
    for iid, qty in alcohol_raw.items():
        if identifier(iid) in ingredients:
            demands_payload.append({
                "ingredient_id": int(identifier(iid)),
                "total_base_qty": number(qty),
                "rounding_mode": "EXACT"
            })

    # Call Live Cloudflare PO Calculation API
    cf_result = calculate_po_via_cloudflare(demands_payload)
    if cf_result.get("success"):
        # Map Cloudflare lines back to app format
        order = []
        for line in cf_result.get("lines", []):
            iid = line["ingredient_id"]
            src_override = st.session_state.source_overrides_v3.get(iid, line.get("source", "Supplier"))
            qty_override = st.session_state.po_qty_overrides_v3.get(iid, line.get("order_qty", 0))
            order.append({
                "ingredient_id": iid,
                "Ingredient": line["name"],
                "Category": line["category"],
                "Source": src_override,
                "Raw demand": line["raw_singles"],
                "Case size": line["pack_qty"],
                "Computed": line["calculated_qty"],
                "Quantity": qty_override,
                "Unit": line["order_unit"],
                "Net": line["net_total"]
            })
    else:
        # Fallback to local calculation if offline
        order = order_from_demand(meal_final, recipe_raw, alcohol_raw, ingredients, cocktail_names,
                                st.session_state.source_overrides_v3, st.session_state.po_qty_overrides_v3, supplier_prices)

    preliminary = order
    st.caption('Change an ingredient’s Source or final order quantity here. Soft drinks & water round UP to full cases (`CEIL`), alcohol counts exact bottles.')
    with st.expander('⚙️ Adjust source or order quantity (optional)',expanded=False):
        row_options=[{'ID':row['ingredient_id'],'Item':row['Ingredient'],'Source':row['Source'],
                      'Calculated':row['Computed'],'Qty override':st.session_state.po_qty_overrides_v3.get(row['ingredient_id'],None),
                      'Unit':row['Unit']} for row in preliminary]
        sig=hashlib.sha256(repr([(x['ID'],x['Source']) for x in row_options]).encode()).hexdigest()[:10]
        changed=st.data_editor(pd.DataFrame(row_options,columns=['ID','Item','Source','Calculated','Qty override','Unit']),
              hide_index=True,use_container_width=True,key=f'source_editor_v3_{sig}',
              disabled=['ID','Item','Calculated','Unit'],
              column_config=compact_columns(pd.DataFrame(row_options),{
                             'ID':None,'Source':st.column_config.SelectboxColumn(options=list(SOURCE_CHOICES),width=105),
                             'Qty override':st.column_config.NumberColumn(min_value=0,step=1,width=72)}))
        switched=False
        for r in changed.to_dict('records'):
            iid=identifier(r['ID']);src=str(r.get('Source') or '')
            if src in SOURCE_CHOICES:
                if src!=st.session_state.source_overrides_v3.get(iid,ingredients[iid].get('Source','Supplier')):
                    st.session_state.source_overrides_v3[iid]=src
                    st.session_state.po_qty_overrides_v3.pop(iid,None)
                    switched=True
            qty=r.get('Qty override')
            if qty is None or pd.isna(qty) or str(qty).strip()=='':
                st.session_state.po_qty_overrides_v3.pop(iid,None)
            else:st.session_state.po_qty_overrides_v3[iid]=number(qty)
        if switched:st.rerun()
        if st.button('Reset PO source and quantity changes',key='reset_po_changes_v3'):
            st.session_state.source_overrides_v3={};st.session_state.po_qty_overrides_v3={};st.rerun()

    vendors=records(SHEET_NAMES['vendors']);venues=records(SHEET_NAMES['venue']);contacts=records(SHEET_NAMES['contacts'])
    with st.sidebar:
        with st.expander('📅 Event & delivery information',expanded=True):
            venue=lookup_select('Delivery venue',venues,'name','po_venue')
            delivery_date=st.date_input('Delivery date',key='po_delivery_date')
            contact=lookup_select('Contact on day',contacts,'name','po_contact')
            delivery_time=st.time_input('Delivery time',key='po_delivery_time',step=900)
            vat=st.number_input('VAT %',value=float(number(po_settings['Default_VAT_Percent'])),
                                min_value=0.,max_value=100.,step=.5)
            venue_name=str(venue.get('name',''))
            if st.session_state.get('_last_venue')!=venue_name:
                st.session_state['po_address']=str(venue.get('address',''))
                st.session_state._last_venue=venue_name
            address=st.text_input('Delivery address',key='po_address')
            if CLOUD_MODE:
                logo_bytes=fetch_cloud_logo(po_settings,store.credentials,bucket='' )
            else:
                logo_bytes=load_default_logo()
            if logo_bytes:
                st.image(BytesIO(logo_bytes),width=85,caption='Company logo')
    meta={'po_date':datetime.now(ZoneInfo('Europe/London')).strftime('%d/%m/%Y'),
          'venue':venue_name,'address':address,'delivery_date':delivery_date.strftime('%d/%m/%Y'),
          'delivery_time':delivery_time.strftime('%H:%M'),
          'contact':f"{contact.get('name','')} · {contact.get('phone','')}"}
    inventory_for_po=st.checkbox('Include alcohol inventory page in relevant Word PO',value=True,
                                 disabled=not bool(include_alcohol and alcohol_raw))
    source_preview=st.radio('Select purchase-order source',SOURCE_CHOICES,
        horizontal=True,key='po_source_preview_v36')
    purchase_left,purchase_right=st.columns([2.15,1.0],gap='medium')
    downloadable=[]
    for src in SOURCE_CHOICES:
        subset=sorted([r.copy() for r in order if r['Source'].casefold()==src.casefold()],
            key=lambda x:(purchase_category(x.get('Category')),str(x['Ingredient']).casefold()))
        meal_breakdown={}
        for item in meal_final:
            iid=identifier(item['Ingredient ID']);key=(iid,item['Meal'])
            meal_breakdown[key]=meal_breakdown.get(key,0)+number(item['base_units'])
        for item in subset:
            unit_factor=pack_factor(ingredients[item['ingredient_id']],item['Source'])
            item['Meal display']={meal:round(meal_breakdown.get((item['ingredient_id'],meal),0)/unit_factor,2)
                                  for meal in MEALS}
        vendor_name='UNIT'
        if src!='Unit':
            options=[str(v.get('vendor_name','')) for v in vendors if v.get('vendor_name')]
            if not options:options=['Unassigned supplier']
            default=next((i for i,x in enumerate(options)
                if (src=='Majestics' and 'majestic' in x.casefold())
                or (src=='Supplier' and 'timesaver' in x.casefold())),0)
            if src==source_preview:
                with purchase_left:
                    vendor_name=st.selectbox(f'Supplier for {src}',options,index=default,key='vendor_source_'+src)
            else:
                vendor_name=st.session_state.get('vendor_source_'+src,options[default])
                if vendor_name not in options:vendor_name=options[default]
        source_meta={**meta,'vendor':vendor_name,'source':src,'vat':vat,
                     'company':po_settings.get('Company_Name','Ragasaan')}
        downloadable.append((src,subset,source_meta))
        if src!=source_preview:continue
        with purchase_left:
            category_caption(f'{src.upper() if src=="Unit" else src} · {len(subset)} items','▣')
            grouped_rows=grouped_preview_rows(subset)
            df=pd.DataFrame([{k:r[k] for k in ('Name','Qty','Unit','Remarks')}
                             for r in grouped_rows],columns=['Name','Qty','Unit','Remarks'])
            if not df.empty:
                df['Qty']=pd.to_numeric(df['Qty'],errors='coerce').apply(
                    lambda v:math.ceil(v-1e-10) if pd.notna(v) else pd.NA).astype('Int64')
                heading_positions={i for i,r in enumerate(grouped_rows) if r['_heading']}
                def preview_style(row):
                    if row.name not in heading_positions:return ['' for _ in row]
                    return ['font-weight:750;background-color:#e4efff;color:#315f92' for _ in row]
                preview_table=df.style.apply(preview_style,axis=1)
            else:preview_table=df
            st.dataframe(preview_table,hide_index=True,use_container_width=True,height=515,
                column_config=compact_columns(df,{
                    'Name':st.column_config.TextColumn('Item / Category',width=290),
                    'Qty':st.column_config.NumberColumn('Qty',width=68,format='%d'),
                    'Unit':st.column_config.TextColumn(width=84),
                    'Remarks':st.column_config.TextColumn(width=190)}))
        with purchase_right:
            st.markdown('**📄 Word purchase-order preview**')
            st.markdown(document_preview_html(subset,source_meta),unsafe_allow_html=True)
            st.caption('Visual approximation; download the Word file for the final printable PO.')
    st.markdown('**Download purchase orders**')
    download_cols=st.columns(3,gap='small')
    for (src,subset,source_meta),col in zip(downloadable,download_cols):
        with col:
            st.download_button(f'⬇ {src} Word PO',data=create_docx(subset,source_meta,logo_bytes,
                subset if inventory_for_po and inventory_items_for_source(subset,ingredients) else None,
                subset,ingredients),
                file_name=f'Ragasaan_PO_{src}.docx',
                mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                key='word_po_v36_'+src,use_container_width=True)

    net=sum(x['Net'] for x in order)
    mcols=st.columns(3)
    mcols[0].metric('Estimated Net',f'£{net:,.2f}')
    mcols[1].metric('Estimated VAT',f'£{net*vat/100:,.2f}')
    mcols[2].metric('Estimated Gross',f'£{net*(1+vat/100):,.2f}')

# -------- Admin Settings --------
with page_admin:
    page_heading('Admin Settings', 'Manage recipes, master data, calculations and users')
    if not admin():
        st.warning("Admin-only area.")
    else:
        maintenance,master,recipe_admin,calc_settings,guide_help,account=st.tabs([
            "📦 Vendors & Venues", "🥫 Ingredients Master", "📒 Recipe Management",
            "🧮 Editable formulas", "📖 Calculation Guide", "🔐 Users & diagnostics"])
        with recipe_admin:
            render_recipe_management(recipes=recipes,ingredients=ingredients,matrix=recipe_matrix,
                store=store,grid=grid,records=records,settings=po_settings,
                recipe_suggestion=recipe_suggestion,after_save=after_save,
                image_bucket='' )
        with maintenance:
            maintenance_cols=st.columns(2,gap='small')
            for ix,(key,col) in enumerate([("vendors","Vendor Data"),("venue","Venue Data"),("contacts","Ragasaan Contacts")]):
                with maintenance_cols[ix%2]:
                    sheet=SHEET_NAMES[key]
                    with st.expander(col):
                        headers=[str(h) for h in grid(sheet)[0]] if grid(sheet) else []
                        editor_table(sheet,col,headers)
        with master:
            headers=[str(h) for h in grid("Ingredients")[0]] if grid("Ingredients") else []
            editor_table("Ingredients","Ingredients Master",headers)
        with account:
            all_users=records(SHEET_NAMES["users"])
            user_frame=pd.DataFrame([{"username":u.get("username"),"role":u.get("role"),
                                        "password_format":"Hashed" if str(u.get("password", "")).startswith("pbkdf2_sha256$") else "Legacy plaintext"} for u in all_users])
            st.dataframe(user_frame,hide_index=True,use_container_width=True)