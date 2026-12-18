INSERT INTO "Product" ("sku","name","category","pricePaise","currency","stock","updatedAt")
VALUES ('CACAO-01','Cocoa','Grocery',34900,'INR',12,NOW()),('MATCHA-01','Matcha','Grocery',69900,'INR',10,NOW())
ON CONFLICT ("sku") DO NOTHING;