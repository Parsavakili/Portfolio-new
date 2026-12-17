import React from 'react';
import { PaymentAndShippingCard } from './shop-admin/PaymentAndShippingCard';
import { SellerAlertsCard } from './shop-admin/SellerAlertsCard';
import { useStoreAlertsController } from './shop-admin/useStoreAlertsController';

interface StoreAlertsPaymentManagerProps {
  isFa: boolean;
}

export const StoreAlertsPaymentManager: React.FC<
  StoreAlertsPaymentManagerProps
> = ({ isFa }) => {
  const ctrl = useStoreAlertsController(isFa);

  return (
    <div className="space-y-6">
      <PaymentAndShippingCard isFa={isFa} ctrl={ctrl} />
      <SellerAlertsCard isFa={isFa} ctrl={ctrl} />
    </div>
  );
};
