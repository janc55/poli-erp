-- Nuevos valores de enum para apertura de inventario y órdenes de compra.

ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'OPENING';
ALTER TYPE "DocumentSequenceType" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER';
