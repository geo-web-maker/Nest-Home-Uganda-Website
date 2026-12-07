import { useTranslation } from 'react-i18next';
import { Modal } from '@shared/components/dialogs/Modal';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { TotpGate } from '@shared/components/security/TotpGate';
import { downloadOptions, type DocKind, type DocRef } from './downloadOptions';
import type { Invoice, Payment } from './billingTypes';
import styles from './BillingPage.module.css';

type RecordTarget = { kind: DocKind; doc: DocRef };

type BillingDialogsProps = {
  today: string;
  busy: boolean;
  selected: Invoice | null;
  selectedPayment: Payment | null;
  downloadTarget: RecordTarget | null;
  onDownloadTargetChange: (target: RecordTarget | null) => void;
  deleteTarget: RecordTarget | null;
  onDeleteTargetChange: (target: RecordTarget | null) => void;
  deleteReason: string;
  onDeleteReasonChange: (value: string) => void;
  onDownload: (path: string, filename: string) => void;
  onCopyWhatsApp: (path: string) => void;
  onDeleteRecord: () => void;
  showPayment: boolean;
  onShowPaymentChange: (value: boolean) => void;
  paymentAmount: string;
  onPaymentAmountChange: (value: string) => void;
  paymentMethod: string;
  onPaymentMethodChange: (value: string) => void;
  payerReference: string;
  onPayerReferenceChange: (value: string) => void;
  paymentDate: string;
  onPaymentDateChange: (value: string) => void;
  onRecordPayment: () => void;
  showVoidInvoice: boolean;
  onShowVoidInvoiceChange: (value: boolean) => void;
  showVoidPayment: boolean;
  onShowVoidPaymentChange: (value: boolean) => void;
  voidReason: string;
  onVoidReasonChange: (value: string) => void;
  onVoidInvoice: () => void;
  onVoidPayment: () => void;
};

/** Confirmation dialogs are isolated from the invoice and receipt list screens. */
export function BillingDialogs({
  today,
  busy,
  selected,
  selectedPayment,
  downloadTarget,
  onDownloadTargetChange,
  deleteTarget,
  onDeleteTargetChange,
  deleteReason,
  onDeleteReasonChange,
  onDownload,
  onCopyWhatsApp,
  onDeleteRecord,
  showPayment,
  onShowPaymentChange,
  paymentAmount,
  onPaymentAmountChange,
  paymentMethod,
  onPaymentMethodChange,
  payerReference,
  onPayerReferenceChange,
  paymentDate,
  onPaymentDateChange,
  onRecordPayment,
  showVoidInvoice,
  onShowVoidInvoiceChange,
  showVoidPayment,
  onShowVoidPaymentChange,
  voidReason,
  onVoidReasonChange,
  onVoidInvoice,
  onVoidPayment,
}: BillingDialogsProps) {
  const { t } = useTranslation('admin');

  return (
    <>
      {downloadTarget ? (
        <Modal
          id="billing-download-dialog"
          title={t('billing.downloadTitle')}
          subtitle={downloadTarget.doc.reference || ''}
          closeLabel={t('billing.close')}
          onClose={() => onDownloadTargetChange(null)}
        >
          <div className={styles.downloadList}>
            {downloadOptions(downloadTarget.kind, downloadTarget.doc).map((option) => (
              <Button
                key={option.labelKey}
                variant="outline"
                onClick={() => {
                  onDownloadTargetChange(null);
                  if (option.type === 'pdf') onDownload(option.path, option.filename);
                  else onCopyWhatsApp(option.path);
                }}
              >
                {t(option.labelKey)}
              </Button>
            ))}
          </div>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <Modal
          id="billing-delete-dialog"
          title={t(
            deleteTarget.kind === 'invoice'
              ? 'billing.deleteInvoiceTitle'
              : 'billing.deleteReceiptTitle',
          )}
          subtitle={deleteTarget.doc.reference || ''}
          closeLabel={t('billing.close')}
          onClose={() => onDeleteTargetChange(null)}
          role="alertdialog"
        >
          <div className={styles.modalBody}>
            <TotpGate>
              <p>
                {t(
                  deleteTarget.kind === 'invoice'
                    ? 'billing.deleteInvoiceWarning'
                    : 'billing.deleteReceiptWarning',
                )}
              </p>
              <Field
                label={t('billing.deleteReason')}
                value={deleteReason}
                onChange={(event) => onDeleteReasonChange(event.target.value)}
                maxLength={300}
              />
              <Button
                variant="outline"
                disabled={busy || deleteReason.trim().length < 5}
                onClick={onDeleteRecord}
              >
                {t('billing.confirmDelete')}
              </Button>
            </TotpGate>
          </div>
        </Modal>
      ) : null}

      {showPayment && selected ? (
        <Modal
          id="billing-payment-dialog"
          title={t('billing.recordPayment')}
          subtitle={selected.reference || ''}
          closeLabel={t('billing.close')}
          onClose={() => onShowPaymentChange(false)}
        >
          <div className={styles.modalBody}>
            <Field
              label={t('billing.paymentAmount')}
              type="number"
              min={1}
              max={selected.balance_ugx}
              value={paymentAmount}
              onChange={(event) => onPaymentAmountChange(event.target.value)}
            />
            <Field
              kind="select"
              label={t('billing.paymentMethod')}
              value={paymentMethod}
              onChange={(event) => onPaymentMethodChange(event.target.value)}
            >
              {['mtn_momo', 'airtel_money', 'bank_transfer', 'cash', 'cheque', 'other'].map((method) => (
                <option key={method} value={method}>
                  {t(`billing.methods.${method}`)}
                </option>
              ))}
            </Field>
            {paymentMethod !== 'cash' ? (
              <Field
                label={t('billing.payerReference')}
                value={payerReference}
                onChange={(event) => onPayerReferenceChange(event.target.value)}
                maxLength={80}
              />
            ) : null}
            <Field
              label={t('billing.paymentDate')}
              type="date"
              value={paymentDate}
              max={today}
              onChange={(event) => onPaymentDateChange(event.target.value)}
            />
            <p className={styles.muted}>{t('billing.idempotencyNote')}</p>
            <div className={styles.actions}>
              <Button
                disabled={
                  busy ||
                  Number(paymentAmount) <= 0 ||
                  Number(paymentAmount) > selected.balance_ugx ||
                  (paymentMethod !== 'cash' && !payerReference.trim()) ||
                  !paymentDate
                }
                onClick={onRecordPayment}
              >
                {t('billing.submitPayment')}
              </Button>
              <Button variant="outline" onClick={() => onShowPaymentChange(false)}>
                {t('billing.cancel')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {showVoidInvoice && selected ? (
        <Modal
          id="billing-void-invoice-dialog"
          title={t('billing.voidInvoiceTitle')}
          closeLabel={t('billing.close')}
          onClose={() => onShowVoidInvoiceChange(false)}
        >
          <div className={styles.modalBody}>
            <TotpGate>
              <Field
                label={t('billing.voidInvoiceReason')}
                value={voidReason}
                onChange={(event) => onVoidReasonChange(event.target.value)}
                maxLength={300}
              />
              <Button
                variant="outline"
                disabled={busy || voidReason.trim().length < 5}
                onClick={onVoidInvoice}
              >
                {t('billing.confirmVoid')}
              </Button>
            </TotpGate>
          </div>
        </Modal>
      ) : null}

      {showVoidPayment && selectedPayment ? (
        <Modal
          id="billing-void-payment-dialog"
          title={t('billing.voidPaymentTitle')}
          subtitle={selectedPayment.reference}
          closeLabel={t('billing.close')}
          onClose={() => onShowVoidPaymentChange(false)}
        >
          <div className={styles.modalBody}>
            <TotpGate>
              <Field
                label={t('billing.voidPaymentReason')}
                value={voidReason}
                onChange={(event) => onVoidReasonChange(event.target.value)}
                maxLength={300}
              />
              <Button
                variant="outline"
                disabled={busy || voidReason.trim().length < 5}
                onClick={onVoidPayment}
              >
                {t('billing.confirmVoidPayment')}
              </Button>
            </TotpGate>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
