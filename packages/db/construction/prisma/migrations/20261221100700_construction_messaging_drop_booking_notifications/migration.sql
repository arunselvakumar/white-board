-- Bookings are removed (ADR CM-0061).
--
-- Business effect: booking notifications (created, confirmed, cancelled)
-- are deleted from everyone's bell, since the booking pages they open no
-- longer exist. Their delivery attempts stay, as for any deleted
-- notification (the foreign key sets `notification_id` to null).
--
-- Schemas: changes construction_messaging only (ADR-0030). Notifications
-- are not business records, so no audit event is written.

DELETE FROM "construction_messaging"."notifications"
 WHERE "menu" = 'sales.bookings' OR "type" LIKE 'booking.%';
