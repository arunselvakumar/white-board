-- Whether White Board staff, signed in as the customer, placed the order
-- (ADR CM-0081 §3). Orders from before this are not told apart and stay false.
ALTER TABLE "construction_organization"."subscription_orders" ADD COLUMN "placed_by_staff" BOOLEAN NOT NULL DEFAULT false;
