import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../../components/admin/PageHeader';
import { BackButton } from '../../../components/admin/BackButton';
import { useDetailBack } from '../../../components/admin/useDetailBack';
import { Notice } from '@shared/components/dialogs/Notice';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import {
  composeServiceDate,
  parseServiceDate,
  serviceFromAgreement,
  serviceProblem,
} from './serviceDate';
import {
  billingBase,
  canDeleteRecord,
  type DocKind,
  type DocRef,
} from './downloadOptions';
import { BillingInvoiceEditor } from './BillingInvoiceEditor';
import { BillingRecordsPanel } from './BillingRecordsPanel';
import { BillingDialogs } from './BillingDialogs';
import { newInvoiceItem, type AgreementOption, type EditorItem, type Invoice, type Payment } from './billingTypes';
import { BillingInvoiceDetail } from './BillingInvoiceDetail';
import { useBillingAgreementOptions } from './useBillingAgreementOptions';
import styles from './BillingPage.module.css';

type PageResult<T> = { items: T[]; total: number };
const today = new Date().toISOString().slice(0, 10);

export function BillingPage() {
  const { t } = useTranslation('admin');
  const location = useLocation();
  const [, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const receiptsView = location.pathname.endsWith('/receipts');
  const canWrite = hasScopes(user, ['billing:write']);
  const canVoid = hasScopes(user, ['billing:void']);
  const [rows, setRows] = useState<Invoice[]>([]);
  const [receiptRows, setReceiptRows] = useState<Payment[]>([]);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [includeTest, setIncludeTest] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [billName, setBillName] = useState('');
  const [billAddress, setBillAddress] = useState('');
  const [billEmail, setBillEmail] = useState('');
  const [billPhone, setBillPhone] = useState('');
  const [careName, setCareName] = useState('');
  const [careProgram, setCareProgram] = useState('');
  const [agreementReference, setAgreementReference] = useState('');
  const [notes, setNotes] = useState('');
  const [isTest, setIsTest] = useState(false);
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [instructions, setInstructions] = useState(t('billing.clientToSupply'));
  const [items, setItems] = useState<EditorItem[]>([newInvoiceItem()]);
  const [showEditor, setShowEditor] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('mtn_momo');
  const [payerReference, setPayerReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [showVoidInvoice, setShowVoidInvoice] = useState(false);
  const [showVoidPayment, setShowVoidPayment] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [downloadTarget, setDownloadTarget] = useState<{ kind: DocKind; doc: DocRef } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: DocKind; doc: DocRef } | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const closeInvoiceDetail = useCallback(() => {
    setSelected(null);
    setShowEditor(false);
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('invoice');
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const invoiceDetailActive = !receiptsView && (showEditor || Boolean(selected));
  useDetailBack(invoiceDetailActive, closeInvoiceDetail);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setMessage('');
    try {
      if (receiptsView) {
        const result = await apiClient.get<PageResult<Payment>>('/admin/billing/payments', {
          params: {
            q: search || undefined,
            status: status || undefined,
            from: fromDate || undefined,
            to: toDate || undefined,
            include_test: includeTest,
            page,
            page_size: pageSize,
          },
        });
        setReceiptRows(result.items);
        setTotalCount(result.total);
        setRows([]);
        setSelected(null);
      } else {
        const result = await apiClient.get<PageResult<Invoice>>('/admin/billing/invoices', {
          params: {
            q: search || undefined,
            status: status || undefined,
            from: fromDate || undefined,
            to: toDate || undefined,
            include_test: includeTest,
            page,
            page_size: pageSize,
          },
        });
        setRows(result.items);
        setTotalCount(result.total);
        setReceiptRows([]);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.loadError'));
    } finally {
      setLoading(false);
    }
  }, [receiptsView, search, status, fromDate, toDate, includeTest, page, t]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    setStatus('');
    setPage(1);
  }, [receiptsView]);

  const total = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum +
          Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unit_price_ugx) || 0),
        0,
      ),
    [items],
  );
  const itemsInvalid = items.some((item) => serviceProblem(item.service) !== '');

  // The agreement dropdown lists real agreements (practice ones for a practice invoice).
  const applyAgreement = useCallback((reference: string, agreement?: AgreementOption) => {
    setAgreementReference(reference);
    if (!agreement) return;
    setBillName(agreement.client_name);
    setBillEmail(agreement.client_email);
    setBillPhone(agreement.client_phone);
    setBillAddress(agreement.client_address);
    setCareName(agreement.patient_name);
    setCareProgram(agreement.program);
    if (agreement.payment_instructions) setInstructions(agreement.payment_instructions);
    const period = serviceFromAgreement(agreement.service_start, agreement.service_end);
    if (period.mode !== 'none') {
      setItems((current) => current.map((item) =>
        item.service.mode === 'none' && !item.service.legacy ? { ...item, service: period } : item,
      ));
    }
  }, []);
  const formatAgreementSelected = useCallback(
    (reference: string) => t('billing.agreementFilled', { reference }),
    [t],
  );
  const { agreements, agreementError, agreementNote, setAgreementNote, chooseAgreement } = useBillingAgreementOptions({
    enabled: showEditor && canWrite,
    practice: isTest,
    onSelected: applyAgreement,
    formatSelectedMessage: formatAgreementSelected,
  });

  const openInvoice = useCallback(
    async (id: string) => {
      setError('');
      setMessage('');
      try {
        const result = await apiClient.get<Invoice>(`/admin/billing/invoices/${id}`);
        setSelected(result);
        setShowEditor(false);
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : t('billing.loadError'));
      }
    },
    [t],
  );

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('invoice');
    if (id && !receiptsView) void openInvoice(id);
  }, [location.search, receiptsView, openInvoice]);

  function startNew() {
    setSelected(null);
    setBillName('');
    setBillAddress('');
    setBillEmail('');
    setBillPhone('');
    setCareName('');
    setCareProgram('');
    setAgreementReference('');
    setNotes('');
    setIsTest(false);
    setIssueDate(today);
    setDueDate(today);
    setInstructions(t('billing.clientToSupply'));
    setItems([newInvoiceItem()]);
    setAgreementNote('');
    setShowEditor(true);
  }

  function startEdit() {
    if (!selected || selected.status !== 'draft') return;
    setBillName(selected.bill_to.name);
    setBillAddress(selected.bill_to.address);
    setBillEmail(selected.bill_to.email);
    setBillPhone(selected.bill_to.phone);
    setCareName(selected.care_recipient?.name || '');
    setCareProgram(selected.care_recipient?.program || '');
    setAgreementReference(selected.agreement_reference || '');
    setNotes(selected.notes || '');
    setIsTest(Boolean(selected.is_test));
    setIssueDate(selected.issue_date);
    setDueDate(selected.due_date);
    setInstructions(selected.payment_instructions || t('billing.clientToSupply'));
    setItems(
      selected.items.map((item) => ({
        description: item.description,
        service: parseServiceDate(item.service_date_text),
        quantity: item.quantity,
        unit_price_ugx: item.unit_price_ugx,
      })),
    );
    setAgreementNote('');
    setShowEditor(true);
  }

  async function saveDraft() {
    setBusy(true);
    setError('');
    setMessage('');
    const body = {
      bill_to: { name: billName, address: billAddress, phone: billPhone, email: billEmail },
      care_recipient: { name: careName, program: careProgram },
      agreement_reference: agreementReference || null,
      items: items.map(({ description, quantity, unit_price_ugx, service }) => ({
        description,
        quantity,
        unit_price_ugx,
        service_date_text: composeServiceDate(service),
      })),
      issue_date: issueDate,
      due_date: dueDate,
      payment_instructions: instructions,
      notes,
      is_test: isTest,
    };
    try {
      const result = selected
        ? await apiClient.patch<Invoice>(`/admin/billing/invoices/${selected.id}`, body)
        : await apiClient.post<Invoice>('/admin/billing/invoices', body);
      setSelected(result);
      setShowEditor(false);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.saveError'));
    } finally {
      setBusy(false);
    }
  }

  async function issue() {
    if (!selected || !window.confirm(t('billing.issueConfirm'))) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiClient.post<Invoice>(
        `/admin/billing/invoices/${selected.id}/issue`,
        {},
      );
      setSelected(result);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.issueError'));
    } finally {
      setBusy(false);
    }
  }

  async function deleteDraft() {
    if (!selected || !window.confirm(t('billing.deleteConfirm'))) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.delete(`/admin/billing/invoices/${selected.id}`);
      setSelected(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.saveError'));
    } finally {
      setBusy(false);
    }
  }

  async function download(path: string, filename: string) {
    try {
      const blob = await apiClient.getBlob(path);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.downloadError'));
    }
  }

  function startPayment() {
    if (!selected) return;
    setPaymentAmount(String(selected.balance_ugx));
    setPaymentDate(today);
    setPaymentMethod('mtn_momo');
    setPayerReference('');
    setIdempotencyKey(crypto.randomUUID());
    setShowPayment(true);
  }

  async function recordPayment() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.post<Payment>(`/admin/billing/invoices/${selected.id}/payments`, {
        amount_ugx: Number(paymentAmount),
        method: paymentMethod,
        payer_reference: payerReference,
        paid_on: paymentDate,
        idempotency_key: idempotencyKey,
      });
      setShowPayment(false);
      setPayerReference('');
      setIdempotencyKey('');
      await openInvoice(selected.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.paymentError'));
    } finally {
      setBusy(false);
    }
  }

  async function emailDocument(path: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiClient.post(path, {});
      setMessage(t('billing.emailSent'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.emailError'));
    } finally {
      setBusy(false);
    }
  }

  async function copyWhatsApp(path: string) {
    try {
      const result = await apiClient.get<{ text: string }>(path);
      await navigator.clipboard.writeText(result.text);
      setMessage(t('billing.whatsappCopied'));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.whatsappError'));
    }
  }

  function openDownload(kind: DocKind, doc: DocRef) {
    setDownloadTarget({ kind, doc });
  }

  function openDelete(kind: DocKind, doc: DocRef) {
    setDeleteReason('');
    setDeleteTarget({ kind, doc });
  }

  /** Deletes an issued invoice or a receipt. The server frees its number and records who did it. */
  async function deleteRecord() {
    if (!deleteTarget) return;
    const { kind, doc } = deleteTarget;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiClient.post(`${billingBase(kind, doc.id)}/delete`, { reason: deleteReason });
      setDeleteTarget(null);
      setDeleteReason('');
      setMessage(t('billing.deleted', { reference: doc.reference || '' }));
      if (kind === 'invoice') {
        setSelected(null);
      } else if (selected) {
        await openInvoice(selected.id);
      }
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.deleteRecordError'));
    } finally {
      setBusy(false);
    }
  }

  async function voidInvoice() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.post(`/admin/billing/invoices/${selected.id}/void`, { reason: voidReason });
      setVoidReason('');
      setShowVoidInvoice(false);
      await openInvoice(selected.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.voidError'));
    } finally {
      setBusy(false);
    }
  }

  async function voidPayment() {
    if (!selectedPayment) return;
    setBusy(true);
    setError('');
    try {
      await apiClient.post(`/admin/billing/payments/${selectedPayment.id}/void`, {
        reason: voidReason,
      });
      setVoidReason('');
      setShowVoidPayment(false);
      if (selected) await openInvoice(selected.id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.voidError'));
    } finally {
      setBusy(false);
    }
  }

  async function reissue() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiClient.post<Invoice>(
        `/admin/billing/invoices/${selected.id}/reissue`,
        {},
      );
      setSelected(result);
      setShowEditor(false);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('billing.reissueError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={[styles.page, invoiceDetailActive ? styles.detailMode : ''].filter(Boolean).join(' ')}>
      <PageHeader
        title={receiptsView ? t('billing.receiptsTitle') : t('billing.title')}
        subtitle={t('billing.intro')}
        actions={
          canWrite && !receiptsView ? (
            <Button onClick={startNew}>{t('billing.newInvoice')}</Button>
          ) : undefined
        }
      />
      {error ? (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      ) : null}
      {message ? (
        <Notice tone="info">
          <p>{message}</p>
        </Notice>
      ) : null}
      <div className={styles.recordsPanel}>
      <BillingRecordsPanel
        receiptsView={receiptsView}
        status={status}
        onStatusChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        fromDate={fromDate}
        onFromDateChange={(value) => {
          setFromDate(value);
          setPage(1);
        }}
        toDate={toDate}
        onToDateChange={(value) => {
          setToDate(value);
          setPage(1);
        }}
        includeTest={includeTest}
        onIncludeTestChange={(value) => {
          setIncludeTest(value);
          setPage(1);
        }}
        page={page}
        pageSize={pageSize}
        totalCount={totalCount}
        onPageChange={setPage}
        loading={loading}
        rows={rows}
        receiptRows={receiptRows}
        canWrite={canWrite}
        canVoid={canVoid}
        onDownload={openDownload}
        onEmail={(path) => void emailDocument(path)}
        onVoidReceipt={(payment) => {
          setSelectedPayment(payment);
          setVoidReason('');
          setShowVoidPayment(true);
        }}
        onDeleteRecord={openDelete}
      />
      </div>
      {showEditor ? (
        <div className={styles.detailStage}>
        <BackButton onClick={closeInvoiceDetail} label={t('common.back')} />
        <BillingInvoiceEditor
          billName={billName}
          billEmail={billEmail}
          billPhone={billPhone}
          billAddress={billAddress}
          careName={careName}
          careProgram={careProgram}
          agreementReference={agreementReference}
          agreements={agreements}
          agreementError={agreementError}
          agreementNote={agreementNote}
          issueDate={issueDate}
          dueDate={dueDate}
          instructions={instructions}
          notes={notes}
          isTest={isTest}
          items={items}
          total={total}
          itemsInvalid={itemsInvalid}
          busy={busy}
          onBillNameChange={setBillName}
          onBillEmailChange={setBillEmail}
          onBillPhoneChange={setBillPhone}
          onBillAddressChange={setBillAddress}
          onCareNameChange={setCareName}
          onCareProgramChange={setCareProgram}
          onChooseAgreement={chooseAgreement}
          onIssueDateChange={setIssueDate}
          onDueDateChange={setDueDate}
          onInstructionsChange={setInstructions}
          onNotesChange={setNotes}
          onPracticeChange={setIsTest}
          onItemChange={(index, patch) => {
            setItems((current) => current.map((item, itemIndex) =>
              itemIndex === index ? { ...item, ...patch } : item,
            ));
          }}
          onAddItem={() => setItems((current) => [...current, newInvoiceItem()])}
          onRemoveItem={(index) => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
          onSave={() => void saveDraft()}
          onCancel={closeInvoiceDetail}
        />
        </div>
      ) : null}
      {selected && !showEditor ? (
        <div className={styles.detailStage}>
        <BackButton onClick={closeInvoiceDetail} label={t('common.back')} />
        <BillingInvoiceDetail
          invoice={selected}
          canWrite={canWrite}
          canVoid={canVoid}
          canDelete={canDeleteRecord('invoice', selected.status)}
          busy={busy}
          onEditDraft={startEdit}
          onDeleteDraft={() => void deleteDraft()}
          onIssue={() => void issue()}
          onDownload={(invoice) => openDownload('invoice', invoice)}
          onEmail={(invoice) => void emailDocument(`/admin/billing/invoices/${invoice.id}/email`)}
          onStartPayment={startPayment}
          onVoidReceipt={(payment) => {
            setSelectedPayment(payment);
            setVoidReason('');
            setShowVoidPayment(true);
          }}
          onDeleteReceipt={(payment) => openDelete('receipt', payment)}
          onReissue={() => void reissue()}
          onVoidInvoice={() => {
            setVoidReason('');
            setShowVoidInvoice(true);
          }}
          onDeleteInvoice={(invoice) => openDelete('invoice', invoice)}
        />
        </div>
      ) : null}
      <BillingDialogs
        today={today}
        busy={busy}
        selected={selected}
        selectedPayment={selectedPayment}
        downloadTarget={downloadTarget}
        onDownloadTargetChange={setDownloadTarget}
        deleteTarget={deleteTarget}
        onDeleteTargetChange={setDeleteTarget}
        deleteReason={deleteReason}
        onDeleteReasonChange={setDeleteReason}
        onDownload={(path, filename) => void download(path, filename)}
        onCopyWhatsApp={(path) => void copyWhatsApp(path)}
        onDeleteRecord={() => void deleteRecord()}
        showPayment={showPayment}
        onShowPaymentChange={setShowPayment}
        paymentAmount={paymentAmount}
        onPaymentAmountChange={setPaymentAmount}
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
        payerReference={payerReference}
        onPayerReferenceChange={setPayerReference}
        paymentDate={paymentDate}
        onPaymentDateChange={setPaymentDate}
        onRecordPayment={() => void recordPayment()}
        showVoidInvoice={showVoidInvoice}
        onShowVoidInvoiceChange={setShowVoidInvoice}
        showVoidPayment={showVoidPayment}
        onShowVoidPaymentChange={setShowVoidPayment}
        voidReason={voidReason}
        onVoidReasonChange={setVoidReason}
        onVoidInvoice={() => void voidInvoice()}
        onVoidPayment={() => void voidPayment()}
      />
    </section>
  );
}
