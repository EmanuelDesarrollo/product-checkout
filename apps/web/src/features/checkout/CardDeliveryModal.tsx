import { type FormEvent, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { detectBrand } from '../../shared/card/detect-brand';
import { formatCardNumber, formatExpiry, onlyDigits } from '../../shared/card/formatters';
import { type CardInput, validateCard } from '../../shared/card/validate-card';
import type { CustomerInput, DeliveryInput } from '../../shared/api/types';
import { CardBrandLogo } from '../../shared/ui/CardBrandLogo';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Modal } from '../../shared/ui/Modal';
import { TextField } from '../../shared/ui/TextField';
import styles from './CardDeliveryModal.module.css';
import { normalizeContact, validateCustomer, validateDelivery } from './checkout-validation';
import { paymentDetailsCancelled, submitPaymentDetails } from './checkout.slice';

const EMPTY_CARD: CardInput = { number: '', expiry: '', cvc: '', holder: '' };
const EMPTY_CUSTOMER: CustomerInput = { fullName: '', email: '', phone: '' };
const EMPTY_DELIVERY: DeliveryInput = { addressLine: '', city: '', region: '', postalCode: '' };

/**
 * Paso 2: datos de la tarjeta y de entrega. Los datos de la tarjeta viven SOLO en el
 * estado local de este componente: nunca entran a Redux ni a localStorage. Al enviar,
 * se tokenizan con el proveedor y a Redux llega solo { brand, last4 } y el token.
 */
export function CardDeliveryModal() {
  const dispatch = useAppDispatch();
  const saved = useAppSelector((state) => state.checkout);
  const submission = saved.paymentDetails;

  const [card, setCard] = useState<CardInput>(EMPTY_CARD);
  // Cliente y entrega se precargan si ya estaban guardados (p. ej. tras recargar la página).
  const [customer, setCustomer] = useState<CustomerInput>(saved.customer ?? EMPTY_CUSTOMER);
  const [delivery, setDelivery] = useState<DeliveryInput>({
    ...EMPTY_DELIVERY,
    ...saved.delivery,
  });
  const [submitted, setSubmitted] = useState(false);

  const errors = {
    ...validateCard(card),
    ...validateCustomer(customer),
    ...validateDelivery(delivery),
  };
  // Los errores se muestran después del primer intento de envío, no mientras se escribe.
  const visible = (field: keyof typeof errors) => (submitted ? errors[field] : undefined);
  const brand = detectBrand(onlyDigits(card.number));
  const submitting = submission.status === 'submitting';

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0 || submitting) return;
    void dispatch(submitPaymentDetails({ ...normalizeContact(customer, delivery), card }));
  };

  return (
    <Modal title="Pago y entrega" onClose={() => dispatch(paymentDetailsCancelled())}>
      <form noValidate onSubmit={onSubmit} className={styles.form} aria-busy={submitting}>
        <fieldset className={styles.section}>
          <legend className={styles.legend}>Tarjeta de crédito</legend>
          <TextField
            label="Número de la tarjeta"
            inputMode="numeric"
            autoComplete="cc-number"
            maxLength={19}
            placeholder="4242 4242 4242 4242"
            value={card.number}
            onChange={(e) => setCard({ ...card, number: formatCardNumber(e.target.value) })}
            error={visible('number')}
            adornment={<CardBrandLogo brand={brand} />}
          />
          <div className={styles.row}>
            <TextField
              label="Vence (MM/AA)"
              inputMode="numeric"
              autoComplete="cc-exp"
              placeholder="12/29"
              value={card.expiry}
              onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })}
              error={visible('expiry')}
            />
            <TextField
              label="CVC"
              inputMode="numeric"
              autoComplete="cc-csc"
              placeholder="123"
              value={card.cvc}
              onChange={(e) => setCard({ ...card, cvc: onlyDigits(e.target.value).slice(0, 4) })}
              error={visible('cvc')}
            />
          </div>
          <TextField
            label="Nombre en la tarjeta"
            autoComplete="cc-name"
            value={card.holder}
            onChange={(e) => setCard({ ...card, holder: e.target.value })}
            error={visible('holder')}
          />
        </fieldset>

        <fieldset className={styles.section}>
          <legend className={styles.legend}>Datos de entrega</legend>
          <TextField
            label="Nombre completo"
            autoComplete="name"
            value={customer.fullName}
            onChange={(e) => setCustomer({ ...customer, fullName: e.target.value })}
            error={visible('fullName')}
          />
          <TextField
            label="Correo electrónico"
            type="email"
            autoComplete="email"
            value={customer.email}
            onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
            error={visible('email')}
          />
          <TextField
            label="Teléfono"
            type="tel"
            autoComplete="tel"
            value={customer.phone}
            onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
            error={visible('phone')}
          />
          <TextField
            label="Dirección"
            autoComplete="street-address"
            value={delivery.addressLine}
            onChange={(e) => setDelivery({ ...delivery, addressLine: e.target.value })}
            error={visible('addressLine')}
          />
          <div className={styles.row}>
            <TextField
              label="Ciudad"
              autoComplete="address-level2"
              value={delivery.city}
              onChange={(e) => setDelivery({ ...delivery, city: e.target.value })}
              error={visible('city')}
            />
            <TextField
              label="Departamento"
              autoComplete="address-level1"
              value={delivery.region}
              onChange={(e) => setDelivery({ ...delivery, region: e.target.value })}
              error={visible('region')}
            />
          </div>
          <TextField
            label="Código postal (opcional)"
            autoComplete="postal-code"
            value={delivery.postalCode ?? ''}
            onChange={(e) => setDelivery({ ...delivery, postalCode: e.target.value })}
            error={visible('postalCode')}
          />
        </fieldset>

        {submission.status === 'failed' && <ErrorState error={submission.error} />}

        <button type="submit" className={styles.submit} disabled={submitting}>
          {submitting ? 'Validando tarjeta…' : 'Continuar'}
        </button>
      </form>
    </Modal>
  );
}
