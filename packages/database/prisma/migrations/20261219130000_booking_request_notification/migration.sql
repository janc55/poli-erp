-- Nuevo tipo de notificación para solicitudes web pendientes de confirmación
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'BOOKING_REQUEST';
