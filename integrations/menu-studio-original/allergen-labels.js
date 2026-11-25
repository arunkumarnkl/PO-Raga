/* Canonical display label for the generic gluten group. Keep named cereals intact. */
(function(root){
  'use strict';
  const names=Object.freeze(['Celery','Gluten','Crustaceans','Eggs','Fish','Lupin','Milk','Molluscs','Mustard','Tree nuts','Peanuts','Sesame','Soya','Sulphites']);
  function normalize(value){
    return String(value??'').trim().replace(/\bcereals\s+containing\s+gluten\b/gi,'Gluten').replace(/^gluten$/i,'Gluten');
  }
  function list(values){
    return [...new Set((Array.isArray(values)?values:String(values??'').split(/[,;]/)).map(normalize).filter(Boolean))];
  }
  function record(item){
    return {...item,allergens:list(item.allergens),mayContain:list(item.mayContain)};
  }
  root.RagaAllergens={names,normalize,list,record};
})(window);
