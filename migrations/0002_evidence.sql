-- Each block is one D1 statement. The Worker must authenticate provider evidence before capture.
CREATE VIEW settled_products AS
SELECT p.order_id, p.captured_at, date(p.captured_at,'+330 minutes','+14 days') AS deadline
FROM payments p JOIN orders o ON o.id=p.order_id
WHERE p.purpose='product' AND p.state='captured' AND p.currency='INR'
 AND p.amount_paise=o.product_paise AND p.fee_paise=0
 AND length(trim(p.provider_order))>0 AND length(trim(p.provider_payment))>0
 AND p.captured_at LIKE '____-__-__T__:__:__%Z' AND date(p.captured_at) IS NOT NULL;
-- statement
CREATE VIEW settled_shipments AS
SELECT s.id FROM shipments s
WHERE datetime(s.verified_at) IS NOT NULL AND (
 (s.method='direct' AND length(trim(s.direct_ref))>0)
 OR (s.method='razorpay' AND s.direct_ref IS NULL AND EXISTS(
 SELECT 1 FROM payments p WHERE p.purpose='shipping' AND p.order_id=s.order_id
 AND p.shipment_id=s.id AND p.state='captured' AND p.currency='INR'
 AND p.amount_paise=s.postage AND p.fee_paise=0
 AND length(trim(p.provider_link))>0 AND length(trim(p.provider_payment))>0
 AND datetime(p.captured_at) IS NOT NULL)));
-- statement
-- Stop on inconsistent historical data. Never rewrite a deadline or infer evidence.
CREATE TABLE evidence_preflight(invalid INTEGER CHECK(invalid=0));
-- statement
INSERT INTO evidence_preflight SELECT 1 WHERE EXISTS(
 SELECT 1 FROM orders o WHERE (o.captured_at IS NOT NULL OR o.due_date IS NOT NULL
 OR o.state NOT IN ('awaiting_payment','cancelled')) AND NOT EXISTS(
 SELECT 1 FROM settled_products p WHERE p.order_id=o.id AND p.captured_at=o.captured_at
 AND p.deadline=o.due_date))
 OR EXISTS(SELECT 1 FROM shipments WHERE state IN('paid','dispatched','delivered')
 AND id NOT IN (SELECT id FROM settled_shipments))
 OR EXISTS(SELECT 1 FROM payments p WHERE state='captured' AND
 ((purpose='product' AND NOT EXISTS(SELECT 1 FROM settled_products v JOIN orders o
 ON o.id=v.order_id WHERE v.order_id=p.order_id AND o.captured_at=v.captured_at AND o.due_date=v.deadline))
 OR (purpose='shipping' AND shipment_id NOT IN (SELECT id FROM settled_shipments))));
-- statement
DROP TABLE evidence_preflight;
-- statement
CREATE TRIGGER new_order BEFORE INSERT ON orders
WHEN NEW.state!='awaiting_payment' OR NEW.captured_at IS NOT NULL OR NEW.due_date IS NOT NULL
 OR typeof(NEW.product_paise)!='integer' OR NEW.product_paise>9007199254740991
 OR NEW.transition_id IS NOT NULL OR EXISTS(SELECT 1 FROM orders WHERE id=NEW.id OR reference=NEW.reference)
BEGIN SELECT RAISE(ABORT,'invalid new order'); END;
-- statement
CREATE TRIGGER order_guard BEFORE UPDATE ON orders
BEGIN
 SELECT RAISE(ABORT,'fixed order values') WHERE NEW.id!=OLD.id OR NEW.product_paise!=OLD.product_paise
 OR (OLD.captured_at IS NOT NULL AND (NEW.captured_at IS NOT OLD.captured_at OR NEW.due_date IS NOT OLD.due_date));
 SELECT RAISE(ABORT,'invalid order transition') WHERE NEW.state!=OLD.state AND NOT (
 (OLD.state='awaiting_payment' AND NEW.state='awaiting_confirmation')
 OR (OLD.state='awaiting_confirmation' AND NEW.state='confirmed')
 OR (OLD.state='confirmed' AND NEW.state='making')
 OR (OLD.state='making' AND NEW.state='packed')
 OR (OLD.state='packed' AND NEW.state='dispatched')
 OR (OLD.state='dispatched' AND NEW.state='delivered')
 OR (NEW.state='cancelled' AND OLD.state NOT IN('dispatched','delivered')));
 SELECT RAISE(ABORT,'capture or deadline mismatch') WHERE
 (NEW.state NOT IN('awaiting_payment','cancelled') OR NEW.captured_at IS NOT NULL OR NEW.due_date IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM settled_products p WHERE p.order_id=NEW.id AND p.captured_at=NEW.captured_at AND p.deadline=NEW.due_date);
 SELECT RAISE(ABORT,'manual confirmation required') WHERE NEW.state='confirmed' AND OLD.state!='confirmed'
 AND (NOT EXISTS(SELECT 1 FROM audit WHERE actor='owner' AND action='confirm' AND resource=NEW.id
 AND trace_id=NEW.transition_id AND length(trim(trace_id))>0 AND julianday(event_at)>=julianday(NEW.captured_at))
 OR EXISTS(SELECT 1 FROM refunds r JOIN payments p ON p.id=r.payment_id WHERE p.order_id=NEW.id AND r.state!='failed'));
 SELECT RAISE(ABORT,'verified handover required') WHERE NEW.state IN ('dispatched','delivered')
 AND NOT EXISTS(SELECT 1 FROM shipments s JOIN settled_shipments v ON v.id=s.id
 WHERE s.order_id=NEW.id AND s.state=NEW.state AND length(trim(s.invoice_file))>0 AND length(trim(s.tracking))>0);
END;
-- statement
CREATE TRIGGER payment_intent BEFORE INSERT ON payments
WHEN NEW.state NOT IN ('created','pending') OR NEW.captured_at IS NOT NULL
 OR NEW.provider_payment IS NOT NULL OR NEW.fee_paise!=0 OR typeof(NEW.amount_paise)!='integer'
 OR NEW.amount_paise>9007199254740991 OR EXISTS(SELECT 1 FROM payments WHERE id=NEW.id
 OR provider_order=NEW.provider_order OR provider_link=NEW.provider_link)
 OR (NEW.purpose='product' AND NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id
 AND state='awaiting_payment' AND product_paise=NEW.amount_paise))
 OR (NEW.purpose='shipping' AND NOT EXISTS(SELECT 1 FROM shipments WHERE id=NEW.shipment_id
 AND order_id=NEW.order_id AND state IN('quoted','requested') AND method='razorpay' AND postage=NEW.amount_paise))
BEGIN SELECT RAISE(ABORT,'invalid payment intent'); END;
-- statement
CREATE TRIGGER payment_guard BEFORE UPDATE ON payments
BEGIN
 SELECT RAISE(ABORT,'fixed payment values') WHERE OLD.state='captured' OR OLD.id!=NEW.id
 OR OLD.order_id!=NEW.order_id OR OLD.purpose!=NEW.purpose OR OLD.shipment_id IS NOT NEW.shipment_id
 OR (NEW.state!='captured' AND (NEW.provider_payment IS NOT NULL OR NEW.captured_at IS NOT NULL))
 OR EXISTS(SELECT 1 FROM payments WHERE id!=NEW.id AND (provider_payment=NEW.provider_payment OR provider_order=NEW.provider_order OR provider_link=NEW.provider_link))
 OR OLD.amount_paise!=NEW.amount_paise OR NEW.fee_paise!=0 OR NEW.currency!='INR'
 OR (OLD.provider_order IS NOT NULL AND OLD.provider_order IS NOT NEW.provider_order)
 OR (OLD.provider_link IS NOT NULL AND OLD.provider_link IS NOT NEW.provider_link);
 SELECT RAISE(ABORT,'invalid capture') WHERE NEW.state='captured' AND
 (OLD.state NOT IN ('created','pending','review') OR length(trim(NEW.provider_payment))=0
 OR NEW.captured_at NOT LIKE '____-__-__T__:__:__%Z' OR datetime(NEW.captured_at) IS NULL
 OR (NEW.purpose='product' AND (coalesce(length(trim(OLD.provider_order)),0)=0
 OR NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id AND product_paise=NEW.amount_paise AND state='awaiting_payment')))
 OR (NEW.purpose='shipping' AND (coalesce(length(trim(OLD.provider_link)),0)=0
 OR NOT EXISTS(SELECT 1 FROM shipments s JOIN orders o ON o.id=s.order_id WHERE o.state='packed'
 AND s.id=NEW.shipment_id AND s.order_id=NEW.order_id AND s.method='razorpay' AND s.state='requested' AND s.postage=NEW.amount_paise))));
END;
-- statement
CREATE TRIGGER capture_product AFTER UPDATE OF state ON payments
WHEN NEW.state='captured' AND NEW.purpose='product'
BEGIN
 UPDATE orders SET state='awaiting_confirmation',version=version+1,captured_at=NEW.captured_at,
 due_date=date(NEW.captured_at,'+330 minutes','+14 days') WHERE id=NEW.order_id;
END;
-- statement
CREATE TRIGGER keep_capture BEFORE DELETE ON payments WHEN OLD.state='captured'
BEGIN SELECT RAISE(ABORT,'keep capture'); END;
-- statement
CREATE TRIGGER receipt_evidence BEFORE INSERT ON receipts
WHEN NOT EXISTS(SELECT 1 FROM orders o JOIN settled_products v ON v.order_id=o.id
 JOIN audit a ON a.resource=o.id AND a.trace_id=o.transition_id AND a.actor='owner' AND a.action='confirm'
 WHERE julianday(NEW.issued_at)>=julianday(a.event_at) AND o.id=NEW.order_id AND o.state='confirmed' AND v.deadline=o.due_date AND v.captured_at=o.captured_at)
 OR EXISTS(SELECT 1 FROM refunds r JOIN payments p ON p.id=r.payment_id WHERE p.order_id=NEW.order_id AND r.state!='failed')
 OR EXISTS(SELECT 1 FROM receipts WHERE id=NEW.id OR order_id=NEW.order_id OR number=NEW.number)
BEGIN SELECT RAISE(ABORT,'receipt requires paid owner confirmation'); END;
-- statement
CREATE TRIGGER freeze_receipt BEFORE UPDATE ON receipts
WHEN NEW.id!=OLD.id OR NEW.order_id!=OLD.order_id OR NEW.number!=OLD.number OR NEW.issued_at!=OLD.issued_at
 OR NEW.snapshot!=OLD.snapshot OR (OLD.file_id IS NOT NULL AND NEW.file_id IS NOT OLD.file_id)
BEGIN SELECT RAISE(ABORT,'issued receipt'); END;
-- statement
CREATE TRIGGER keep_receipt BEFORE DELETE ON receipts
BEGIN SELECT RAISE(ABORT,'issued receipt'); END;
-- statement
CREATE TRIGGER new_quote BEFORE INSERT ON shipments
WHEN NEW.state NOT IN ('quoted','requested') OR typeof(NEW.postage)!='integer' OR NEW.postage>9007199254740991
 OR NOT EXISTS(SELECT 1 FROM orders WHERE id=NEW.order_id AND state='packed')
 OR EXISTS(SELECT 1 FROM shipments WHERE id=NEW.id OR (order_id=NEW.order_id AND rev=NEW.rev)
 OR (order_id=NEW.order_id AND state NOT IN ('cancelled','replaced')))
BEGIN SELECT RAISE(ABORT,'invalid quote'); END;
-- statement
CREATE TRIGGER shipment_guard BEFORE UPDATE ON shipments
BEGIN
 SELECT RAISE(ABORT,'fixed quote') WHERE NEW.id!=OLD.id OR NEW.order_id!=OLD.order_id OR NEW.rev!=OLD.rev
 OR NEW.grams!=OLD.grams OR NEW.measurements!=OLD.measurements OR NEW.carrier!=OLD.carrier OR NEW.service!=OLD.service
 OR (OLD.state IN ('dispatched','delivered') AND (OLD.invoice_file IS NOT NEW.invoice_file OR OLD.tracking IS NOT NEW.tracking))
 OR NEW.postage!=OLD.postage OR NEW.method!=OLD.method OR NEW.quote_file!=OLD.quote_file
 OR (OLD.state IN ('paid','dispatched','delivered') AND (NEW.direct_ref IS NOT OLD.direct_ref OR NEW.verified_at IS NOT OLD.verified_at));
 SELECT RAISE(ABORT,'invalid shipment transition') WHERE NEW.state!=OLD.state AND NOT (
 (OLD.state='quoted' AND NEW.state='requested') OR (OLD.state='requested' AND NEW.state='paid')
 OR (OLD.state='paid' AND NEW.state='dispatched') OR (OLD.state='dispatched' AND NEW.state='delivered')
 OR (OLD.state IN('quoted','requested') AND NEW.state IN('cancelled','replaced') AND
 NOT EXISTS(SELECT 1 FROM payments WHERE shipment_id=OLD.id AND state='captured')));
 SELECT RAISE(ABORT,'missing handover evidence') WHERE NEW.state IN('dispatched','delivered')
 AND (length(trim(NEW.invoice_file))=0 OR length(trim(NEW.tracking))=0);
END;
-- statement
CREATE TRIGGER shipping_evidence AFTER UPDATE ON shipments
WHEN NEW.state IN('paid','dispatched','delivered') AND
 (NEW.id NOT IN (SELECT id FROM settled_shipments) OR NOT EXISTS(
 SELECT 1 FROM orders WHERE id=NEW.order_id AND state IN('packed','dispatched','delivered')))
BEGIN SELECT RAISE(ABORT,'missing shipping payment'); END;
-- statement
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit
BEGIN SELECT RAISE(ABORT,'append only audit'); END;
-- statement
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit
BEGIN SELECT RAISE(ABORT,'append only audit'); END;
-- statement
CREATE TRIGGER audit_no_replace BEFORE INSERT ON audit WHEN EXISTS(SELECT 1 FROM audit WHERE id=NEW.id)
BEGIN SELECT RAISE(ABORT,'append only audit'); END;
-- statement
CREATE TRIGGER keep_shipment BEFORE DELETE ON shipments
BEGIN SELECT RAISE(ABORT,'keep shipment history'); END;
