-- Initial design for local SQLite and Cloudflare D1. Apply to an empty test database first.
PRAGMA foreign_keys=ON;
CREATE TABLE categories(
 id TEXT PRIMARY KEY NOT NULL, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
 position INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE products(
 id TEXT PRIMARY KEY NOT NULL, slug TEXT UNIQUE NOT NULL, current_rev INTEGER,
 latest_rev INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 1 CHECK(hidden IN(0,1)),
 version INTEGER NOT NULL DEFAULT 1,
 FOREIGN KEY(id,current_rev) REFERENCES revisions(product_id,rev)
);
CREATE TABLE revisions(
 product_id TEXT NOT NULL REFERENCES products(id), rev INTEGER NOT NULL CHECK(rev>0),
 category_id TEXT REFERENCES categories(id), details TEXT NOT NULL CHECK(json_valid(details)),
 created_at TEXT NOT NULL, PRIMARY KEY(product_id,rev)
);
CREATE INDEX revisions_by_category ON revisions(category_id,product_id);
CREATE TABLE content(
 section TEXT NOT NULL, version INTEGER NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
 published INTEGER NOT NULL DEFAULT 0 CHECK(published IN(0,1)), PRIMARY KEY(section,version)
);
CREATE UNIQUE INDEX live_content ON content(section) WHERE published=1;
CREATE TABLE orders(
 id TEXT PRIMARY KEY NOT NULL, reference TEXT UNIQUE NOT NULL, buyer TEXT NOT NULL CHECK(json_valid(buyer)),
 product_paise INTEGER NOT NULL CHECK(product_paise>0), policy_version TEXT NOT NULL,
 accepted_at TEXT NOT NULL, captured_at TEXT, due_date TEXT, delivered_at TEXT,
 state TEXT NOT NULL CHECK(state IN('awaiting_payment','awaiting_confirmation','confirmed','making','packed','dispatched','delivered','cancelled')),
 version INTEGER NOT NULL DEFAULT 1, transition_id TEXT UNIQUE,
 CHECK(state IN('awaiting_payment','cancelled') OR (due_date IS NOT NULL AND captured_at IS NOT NULL))
);
CREATE INDEX orders_work ON orders(state,due_date);
CREATE TABLE lines(
 order_id TEXT NOT NULL REFERENCES orders(id), line_id TEXT NOT NULL, product_id TEXT NOT NULL,
 rev INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
 quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99),
 unit_paise INTEGER NOT NULL CHECK(unit_paise>0),
 PRIMARY KEY(order_id,line_id), FOREIGN KEY(product_id,rev) REFERENCES revisions(product_id,rev)
);
CREATE TABLE shipments(
 id TEXT PRIMARY KEY NOT NULL, order_id TEXT NOT NULL REFERENCES orders(id),
 rev INTEGER NOT NULL, carrier TEXT NOT NULL, service TEXT NOT NULL,
 grams INTEGER NOT NULL CHECK(grams>0), measurements TEXT NOT NULL CHECK(json_valid(measurements)),
 postage INTEGER NOT NULL CHECK(postage>0), method TEXT NOT NULL CHECK(method IN('razorpay','direct')),
 state TEXT NOT NULL CHECK(state IN('quoted','requested','paid','dispatched','delivered','replaced','cancelled')),
 quote_file TEXT NOT NULL, direct_ref TEXT UNIQUE, verified_at TEXT, invoice_file TEXT, tracking TEXT,
 UNIQUE(order_id,rev), UNIQUE(order_id,id),
 CHECK(state NOT IN('paid','dispatched','delivered') OR (verified_at IS NOT NULL AND (method='razorpay' OR direct_ref IS NOT NULL))),
 CHECK(state NOT IN('dispatched','delivered') OR (invoice_file IS NOT NULL AND tracking IS NOT NULL))
);
CREATE UNIQUE INDEX active_quote ON shipments(order_id) WHERE state NOT IN('replaced','cancelled');
CREATE TABLE payments(
 id TEXT PRIMARY KEY NOT NULL, order_id TEXT NOT NULL REFERENCES orders(id),
 purpose TEXT NOT NULL CHECK(purpose IN('product','shipping')), shipment_id TEXT,
 amount_paise INTEGER NOT NULL CHECK(amount_paise>0), fee_paise INTEGER NOT NULL DEFAULT 0 CHECK(fee_paise>=0),
 currency TEXT NOT NULL DEFAULT 'INR' CHECK(currency='INR'),
 provider_order TEXT UNIQUE, provider_link TEXT UNIQUE, provider_payment TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN('created','pending','captured','failed','cancelled','review')),
 breakdown TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(breakdown)), captured_at TEXT,
 FOREIGN KEY(order_id,shipment_id) REFERENCES shipments(order_id,id),
 CHECK((purpose='product' AND shipment_id IS NULL) OR (purpose='shipping' AND shipment_id IS NOT NULL)),
 CHECK(state<>'captured' OR (provider_payment IS NOT NULL AND captured_at IS NOT NULL))
);
CREATE UNIQUE INDEX accepted_capture ON payments(order_id,purpose) WHERE state='captured';
CREATE INDEX payments_work ON payments(state,order_id);
CREATE TABLE refunds(
 id TEXT PRIMARY KEY NOT NULL,payment_id TEXT NOT NULL REFERENCES payments(id), provider_ref TEXT UNIQUE,
 paise INTEGER NOT NULL CHECK(paise>0), reason TEXT NOT NULL, created_at TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN('pending','processed','failed','review'))
);
CREATE INDEX refunds_payment ON refunds(payment_id);
CREATE TABLE receipts(
 id TEXT PRIMARY KEY NOT NULL, order_id TEXT UNIQUE NOT NULL REFERENCES orders(id),
 number TEXT UNIQUE NOT NULL, issued_at TEXT NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), file_id TEXT
);
CREATE TRIGGER check_confirmation BEFORE INSERT ON receipts
WHEN NOT EXISTS(SELECT 1 FROM orders o JOIN payments p ON p.order_id=o.id
 WHERE o.id=NEW.order_id AND o.state='confirmed' AND p.state='captured' AND p.purpose='product')
BEGIN SELECT RAISE(ABORT,'confirmation required'); END;
CREATE TABLE mail(
 id TEXT PRIMARY KEY NOT NULL, order_id TEXT NOT NULL REFERENCES orders(id), event_key TEXT UNIQUE NOT NULL,
 template TEXT NOT NULL, recipient_role TEXT NOT NULL CHECK(recipient_role IN('buyer','owner')),
 state TEXT NOT NULL CHECK(state IN('queued','leased','sent','review','cancelled')), attempts INTEGER NOT NULL DEFAULT 0,
 next_at TEXT NOT NULL, lease_digest TEXT, lease_until TEXT, last_code TEXT, sent_at TEXT
);
CREATE INDEX mail_work ON mail(state,next_at);
CREATE TABLE events(
 event_id TEXT PRIMARY KEY NOT NULL, event_type TEXT NOT NULL, received_at TEXT NOT NULL,
 provider_ref TEXT, body_digest TEXT NOT NULL, state TEXT NOT NULL
);
CREATE TABLE operations(
 scope TEXT NOT NULL, key TEXT NOT NULL, request_digest TEXT NOT NULL, resource_id TEXT,
 state TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(scope,key)
);
CREATE TABLE grants(
 digest TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK(kind IN('owner','tracking','checkout','status')),
 subject TEXT NOT NULL, expires_at TEXT NOT NULL, last_used TEXT, revoked_at TEXT
);
CREATE INDEX grant_expiry ON grants(expires_at);
CREATE TABLE audit(
 id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, resource TEXT NOT NULL,
 event_at TEXT NOT NULL, trace_id TEXT NOT NULL
);
CREATE INDEX audit_resource ON audit(resource,event_at);
