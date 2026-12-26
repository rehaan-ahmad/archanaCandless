"""Run with python3 checks/verify.py. No network, file writes or provider calls."""
import hashlib
import json
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def read(name):
    return (ROOT / name).read_text(encoding="utf-8")

def check(condition, message):
    if not condition:
        raise ValueError(message)

def files():
    missing = []
    for row in read("checks/assets.sha256").splitlines():
        digest, name = row.split("  ")
        if name.startswith("references/") and not (ROOT / name).exists():
            missing.append(name)
            continue
        check(hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == digest, name)
    if missing:
        print("Private references absent. Restore them before visual review.", missing)
    pages = [ROOT / a for a in ("README.md", "AGENTS.md", "HANDOFF.md")]
    pages += list((ROOT / "docs").glob("*.md")) + list((ROOT / "prompts").glob("*.md"))
    for page in pages:
        body = page.read_text(encoding="utf-8")
        check(body.count("```") % 2 == 0, page.name)
        for link in re.findall(r'\]\(([^)]+)\)', body):
            if link.startswith(("https://","#")):
                continue
            target = (page.parent / link).resolve()
            check(target.is_file() or str(target.relative_to(ROOT)) in missing, link)
    print("OK | links and supplied assets |",len(pages),"Markdown files")

def contract():
    api = json.loads(read("contracts/openapi.json"))
    names = set()
    for path, methods in api["paths"].items():
        for method, spec in methods.items():
            name = spec["operationId"]
            check(name not in names, name)
            names.add(name)
            expected = set(re.findall(r'{([^}]+)}',path))
            actual = {p["name"] for p in spec["parameters"] if p["in"]=="path"}
            check(actual == expected, path)
            if path.startswith("/owner/") and name not in ("signIn","getChallenge"):
                check(spec["security"]==[{"owner":[]}], name)
            if path.startswith("/mail/"):
                check(spec["security"]==[{"mail":[]}], name)
            if path.startswith("/hooks/"):
                check(spec["security"]==[{"signature":[]}], name)
            check("default" in spec["responses"],name)
    print("OK | operation IDs, route parameters and restricted routes |",len(names),"operations")

def price(product,c):
    opts = c["options"]
    if not 1 <= c["quantity"] <= 99:
        return "QUANTITY"
    if set(opts) - {g["id"] for g in product["groups"]}:
        return "UNKNOWN_GROUP"
    total = product["basePaise"]
    for group in product["groups"]:
        v = opts.get(group["id"])
        if not v:
            if group["required"]:
                return "MISSING_CHOICE"
            continue
        if group["kind"]=="single":
            amounts = {x["id"]:x["extraPaise"] for x in group["choices"]}
            if v not in amounts:
                return "UNKNOWN_CHOICE"
            total += amounts[v]
        elif group["kind"]=="toggle":
            total += group["choices"][0]["extraPaise"]
        else:
            total += group["textPaise"]
    return total*c["quantity"]

def examples():
    x = json.loads(read("contracts/examples.json"))
    for c in x["cases"]:
        check(price(x["product"],c)==c.get("expectedPaise",c.get("error")),c)
    for d in x["dates"]:
        t = datetime.fromisoformat(d["capture"].replace("Z","+00:00"))
        india = timezone(timedelta(hours=5,minutes=30))
        check(str(t.astimezone(india).date()+timedelta(days=14))==d["due"],d)
    l = x["ledger"]
    check(l["productPaise"]+l["shippingPaise"]==l["buyerTotalPaise"],l)
    check(l["productPaise"]==l["storeIfDirectPaise"],l)
    print("OK | example amounts, errors, dates and ledger")

def database():
    db = sqlite3.connect(":memory:")
    db.executescript(read("contracts/schema.sql"))
    run = db.execute
    def reject(sql):
        try:
            run(sql)
        except sqlite3.IntegrityError:
            return
        raise AssertionError(sql)
    run("INSERT INTO products(id,slug) VALUES('p','rose')")
    run("INSERT INTO revisions VALUES('p',1,NULL,'{}','now')")
    run("UPDATE products SET current_rev=1,latest_rev=1,hidden=0")
    reject("UPDATE products SET current_rev=9")
    run("INSERT INTO orders(id,reference,buyer,product_paise,policy_version,accepted_at,state) VALUES('o','AC-1','{}',109600,'v1','now','awaiting_payment')")
    run("INSERT INTO lines VALUES('o','a','p',1,'{}',2,54800)")
    reject("INSERT INTO lines VALUES('o','b','p',1,'{}',0,54800)")
    receipt = "INSERT INTO receipts VALUES('r','o','R1','now','{}',NULL)"
    reject(receipt)
    run("INSERT INTO payments(id,order_id,purpose,amount_paise,provider_payment,state,captured_at) VALUES('a','o','product',109600,'paid1','captured','now')")
    reject("INSERT INTO payments(id,order_id,purpose,amount_paise,provider_payment,state,captured_at) VALUES('b','o','product',109600,'paid2','captured','now')")
    run("UPDATE orders SET state='awaiting_confirmation',due_date='2027-01-07',captured_at='now'")
    reject(receipt)
    run("UPDATE orders SET state='confirmed'")
    run(receipt)
    reject("INSERT INTO receipts VALUES('s','o','R2','now','{}',NULL)")
    run("UPDATE orders SET state='packed'")
    run("INSERT INTO shipments(id,order_id,rev,carrier,service,grams,measurements,postage,method,state,quote_file) VALUES('s1','o',1,'India Post','Parcel',1250,'{}',12500,'direct','requested','f')")
    reject("UPDATE shipments SET state='paid',verified_at='now'")
    reject("INSERT INTO shipments(id,order_id,rev,carrier,service,grams,measurements,postage,method,state,quote_file) VALUES('s2','o',2,'DTDC','Express',1250,'{}',15000,'razorpay','quoted','g')")
    run("UPDATE shipments SET state='paid',direct_ref='verified',verified_at='now'")
    reject("UPDATE shipments SET state='dispatched'")
    run("INSERT INTO mail(id,order_id,event_key,template,recipient_role,state,next_at) VALUES('m','o','o:receipt','confirmed','buyer','queued','now')")
    reject("INSERT INTO mail(id,order_id,event_key,template,recipient_role,state,next_at) VALUES('n','o','o:receipt','confirmed','buyer','queued','now')")
    check(not list(run("PRAGMA foreign_key_check")), "foreign keys")
    print("OK | SQLite initial schema and integrity checks")
    db.close()

if __name__=="__main__":
    files()
    contract()
    examples()
    database()
    print("Kit checks only. Run the application tests separately.")
