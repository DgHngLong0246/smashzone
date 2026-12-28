CREATE FUNCTION delivery_notice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ref TEXT;
  buyer TEXT;
  title TEXT;
  admin_title TEXT;
  number TEXT;
BEGIN
  IF TG_TABLE_NAME='OrderEvent' THEN
    IF NEW.action IN ('NEW','SETTLEMENT','RESOLVE','COD_PAID') THEN RETURN NEW; END IF;
    ref:=NEW."orderId";
    title:=NEW.message;
    IF NEW.action IN ('FAILED','RETURN_REQUEST','HANDOVER','RETURNED') THEN admin_title:=title; END IF;
    IF NEW.action='DELIVERED' AND EXISTS (SELECT 1 FROM "Shipment" s JOIN "Collection" c ON c."shipmentId"=s.id WHERE s."orderId"=ref) THEN
      admin_title:='Có tiền COD cần kiểm tra, đối soát';
    END IF;
  ELSE
    ref:=NEW.id;
    IF TG_OP='INSERT' THEN title:='Đã tiếp nhận đơn hàng'; admin_title:=title;
    ELSIF NEW."paymentStatus"='PAID' AND OLD."paymentStatus"<>'PAID' THEN title:='Đã xác nhận thanh toán';
    ELSE RETURN NEW; END IF;
  END IF;
  SELECT "userId","orderCode" INTO buyer,number FROM "Order" WHERE id=ref;
  IF buyer IS NOT NULL AND title IS NOT NULL THEN
    INSERT INTO "Notice"(id,"userId",message,path) VALUES (gen_random_uuid()::text,buyer,number||' · '||title,'/account/orders/'||ref);
  END IF;
  IF admin_title IS NOT NULL THEN
    INSERT INTO "Notice"(id,"userId",message,path)
    SELECT gen_random_uuid()::text,id,number||' · '||admin_title,'/admin/orders/'||ref FROM "User" WHERE role='ADMIN' AND "isActive";
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER notify_order AFTER INSERT OR UPDATE OF "paymentStatus" ON "Order" FOR EACH ROW EXECUTE FUNCTION delivery_notice();
CREATE TRIGGER notify_event AFTER INSERT ON "OrderEvent" FOR EACH ROW EXECUTE FUNCTION delivery_notice();
