-- Finance projection for the shared commercial record. No legacy rows are backfilled.
-- Finance's existing extras table stores net total as a single unit to preserve fixed discounts.
-- Detailed PAX, rate, discounts and exact gross/VAT stay in the commercial payload.
CREATE TRIGGER IF NOT EXISTS ops_drinks_project_insert
AFTER INSERT ON ops_drinks_commercial
WHEN json_extract(NEW.payload,'$.projectionVersion')=1
BEGIN
  
  -- Create a stable Finance identity only when there is a charge.
  INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,client_status,note,created_by,updated_by)
  SELECT json_extract(NEW.payload,'$.financeIds.package'),NEW.event_id,'Drinks',json_extract(NEW.payload,'$.labels.package'),1,1,0,json_extract(NEW.payload,'$.amounts.package.netPence'),json_extract(NEW.payload,'$.terms.vatBasisPoints'),CASE WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,'Managed drinks package; see commercial record',NEW.updated_by,NEW.updated_by
  WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.package.grossPence')>0
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='package');
  INSERT INTO ops_drinks_commercial_finance_link(commercial_id,line_kind,extra_id)
  SELECT NEW.id,'package',json_extract(NEW.payload,'$.financeIds.package') WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.package.grossPence')>0 AND EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=json_extract(NEW.payload,'$.financeIds.package'))
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='package');
  UPDATE ops_finance_extras SET
    description=json_extract(NEW.payload,'$.labels.package'),
    unit_sale_pence=CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.package.netPence'),0) END,
    vat_basis_points=json_extract(NEW.payload,'$.terms.vatBasisPoints'),
    client_status=CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.package.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,
    revision=revision+1,updated_by=NEW.updated_by,updated_at=NEW.updated_at
  WHERE id=(SELECT extra_id FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='package')
    AND (description IS NOT json_extract(NEW.payload,'$.labels.package') OR unit_sale_pence IS NOT CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.package.netPence'),0) END OR vat_basis_points IS NOT json_extract(NEW.payload,'$.terms.vatBasisPoints') OR client_status IS NOT CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.package.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END);
  
  -- Create a stable Finance identity only when there is a charge.
  INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,client_status,note,created_by,updated_by)
  SELECT json_extract(NEW.payload,'$.financeIds.wine'),NEW.event_id,'Drinks',json_extract(NEW.payload,'$.labels.wine'),1,1,0,json_extract(NEW.payload,'$.amounts.wine.netPence'),json_extract(NEW.payload,'$.terms.vatBasisPoints'),CASE WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,'Managed drinks package; see commercial record',NEW.updated_by,NEW.updated_by
  WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.wine.grossPence')>0
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='wine');
  INSERT INTO ops_drinks_commercial_finance_link(commercial_id,line_kind,extra_id)
  SELECT NEW.id,'wine',json_extract(NEW.payload,'$.financeIds.wine') WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.wine.grossPence')>0 AND EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=json_extract(NEW.payload,'$.financeIds.wine'))
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='wine');
  UPDATE ops_finance_extras SET
    description=json_extract(NEW.payload,'$.labels.wine'),
    unit_sale_pence=CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.wine.netPence'),0) END,
    vat_basis_points=json_extract(NEW.payload,'$.terms.vatBasisPoints'),
    client_status=CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.wine.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,
    revision=revision+1,updated_by=NEW.updated_by,updated_at=NEW.updated_at
  WHERE id=(SELECT extra_id FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='wine')
    AND (description IS NOT json_extract(NEW.payload,'$.labels.wine') OR unit_sale_pence IS NOT CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.wine.netPence'),0) END OR vat_basis_points IS NOT json_extract(NEW.payload,'$.terms.vatBasisPoints') OR client_status IS NOT CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.wine.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END);
  
END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_project_update
AFTER UPDATE ON ops_drinks_commercial
WHEN json_extract(NEW.payload,'$.projectionVersion')=1
BEGIN
  
  -- Create a stable Finance identity only when there is a charge.
  INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,client_status,note,created_by,updated_by)
  SELECT json_extract(NEW.payload,'$.financeIds.package'),NEW.event_id,'Drinks',json_extract(NEW.payload,'$.labels.package'),1,1,0,json_extract(NEW.payload,'$.amounts.package.netPence'),json_extract(NEW.payload,'$.terms.vatBasisPoints'),CASE WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,'Managed drinks package; see commercial record',NEW.updated_by,NEW.updated_by
  WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.package.grossPence')>0
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='package');
  INSERT INTO ops_drinks_commercial_finance_link(commercial_id,line_kind,extra_id)
  SELECT NEW.id,'package',json_extract(NEW.payload,'$.financeIds.package') WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.package.grossPence')>0 AND EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=json_extract(NEW.payload,'$.financeIds.package'))
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='package');
  UPDATE ops_finance_extras SET
    description=json_extract(NEW.payload,'$.labels.package'),
    unit_sale_pence=CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.package.netPence'),0) END,
    vat_basis_points=json_extract(NEW.payload,'$.terms.vatBasisPoints'),
    client_status=CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.package.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,
    revision=revision+1,updated_by=NEW.updated_by,updated_at=NEW.updated_at
  WHERE id=(SELECT extra_id FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='package')
    AND (description IS NOT json_extract(NEW.payload,'$.labels.package') OR unit_sale_pence IS NOT CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.package.netPence'),0) END OR vat_basis_points IS NOT json_extract(NEW.payload,'$.terms.vatBasisPoints') OR client_status IS NOT CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.package.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END);
  
  -- Create a stable Finance identity only when there is a charge.
  INSERT INTO ops_finance_extras(id,event_id,category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,client_status,note,created_by,updated_by)
  SELECT json_extract(NEW.payload,'$.financeIds.wine'),NEW.event_id,'Drinks',json_extract(NEW.payload,'$.labels.wine'),1,1,0,json_extract(NEW.payload,'$.amounts.wine.netPence'),json_extract(NEW.payload,'$.terms.vatBasisPoints'),CASE WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,'Managed drinks package; see commercial record',NEW.updated_by,NEW.updated_by
  WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.wine.grossPence')>0
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='wine');
  INSERT INTO ops_drinks_commercial_finance_link(commercial_id,line_kind,extra_id)
  SELECT NEW.id,'wine',json_extract(NEW.payload,'$.financeIds.wine') WHERE NEW.status<>'Cancelled' AND json_extract(NEW.payload,'$.amounts.wine.grossPence')>0 AND EXISTS(SELECT 1 FROM ops_finance_extras WHERE id=json_extract(NEW.payload,'$.financeIds.wine'))
    AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='wine');
  UPDATE ops_finance_extras SET
    description=json_extract(NEW.payload,'$.labels.wine'),
    unit_sale_pence=CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.wine.netPence'),0) END,
    vat_basis_points=json_extract(NEW.payload,'$.terms.vatBasisPoints'),
    client_status=CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.wine.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END,
    revision=revision+1,updated_by=NEW.updated_by,updated_at=NEW.updated_at
  WHERE id=(SELECT extra_id FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.id AND line_kind='wine')
    AND (description IS NOT json_extract(NEW.payload,'$.labels.wine') OR unit_sale_pence IS NOT CASE WHEN NEW.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(NEW.payload,'$.amounts.wine.netPence'),0) END OR vat_basis_points IS NOT json_extract(NEW.payload,'$.terms.vatBasisPoints') OR client_status IS NOT CASE WHEN NEW.status='Cancelled' OR COALESCE(json_extract(NEW.payload,'$.amounts.wine.grossPence'),0)=0 THEN 'Rejected' WHEN NEW.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END);
  
END;
-- Prevent silent edits to invoiced rows; amendments require a credit/rebill workflow.
CREATE TRIGGER IF NOT EXISTS ops_drinks_billed_projection_guard
BEFORE UPDATE ON ops_finance_extras
WHEN OLD.billing_status<>'Unbilled'
 AND EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE extra_id=OLD.id)
 AND (NEW.unit_sale_pence<>OLD.unit_sale_pence OR NEW.vat_basis_points<>OLD.vat_basis_points OR NEW.client_status<>OLD.client_status OR NEW.quantity<>OLD.quantity OR NEW.units<>OLD.units)
BEGIN SELECT RAISE(ABORT,'DRINKS_BILLED_AMENDMENT_REQUIRES_FINANCE'); END;
-- Generic finance mutations cannot change a managed commercial line independently.
CREATE TRIGGER IF NOT EXISTS ops_drinks_managed_extra_guard
BEFORE UPDATE ON ops_finance_extras
WHEN EXISTS(
 SELECT 1 FROM ops_drinks_commercial_finance_link l JOIN ops_drinks_commercial c ON c.id=l.commercial_id
 WHERE l.extra_id=OLD.id AND json_extract(c.payload,'$.projectionVersion')=1
 AND (NEW.event_id<>c.event_id OR NEW.id<>OLD.id OR NEW.category<>'Drinks' OR NEW.quantity<>1 OR NEW.units<>1 OR NEW.unit_cost_pence<>0
 OR NEW.operational_key<>'' OR NEW.operational_target<>''
 OR NEW.description IS NOT json_extract(c.payload,'$.labels.'||l.line_kind)
 OR NEW.unit_sale_pence IS NOT CASE WHEN c.status='Cancelled' THEN 0 ELSE COALESCE(json_extract(c.payload,'$.amounts.'||l.line_kind||'.netPence'),0) END
 OR NEW.vat_basis_points IS NOT json_extract(c.payload,'$.terms.vatBasisPoints')
 OR NEW.client_status IS NOT CASE WHEN c.status='Cancelled' OR COALESCE(json_extract(c.payload,'$.amounts.'||l.line_kind||'.grossPence'),0)=0 THEN 'Rejected' WHEN c.status='Confirmed' THEN 'Accepted' ELSE 'Draft' END))
BEGIN SELECT RAISE(ABORT,'DRINKS_MANAGED_EXTRA'); END;
