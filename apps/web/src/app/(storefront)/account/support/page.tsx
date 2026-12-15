'use client';

import React, { useEffect, useState } from 'react';
import { AccountShell } from '@/components/storefront/AccountShell';
import { apiRequest } from '@/lib/api';
import { useStore } from '@/context/StoreContext';

export default function SupportTicketsPage() {
  const { customer, showToast } = useStore();
  const [tickets, setTickets] = useState<any[]>([]);
  const [subject, setSubject] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [submittingNew, setSubmittingNew] = useState(false);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [sendingTicketId, setSendingTicketId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const load = () => {
    if (customer) apiRequest('/me/support-tickets').then(setTickets).catch(() => undefined);
  };
  useEffect(load, [customer]);

  const handleSendReply = async (ticketId: string) => {
    const text = (replyText[ticketId] || '').trim();
    if (!text) {
      setErrorMsg('Please enter a message before sending your reply.');
      return;
    }
    setErrorMsg('');
    setSendingTicketId(ticketId);
    try {
      await apiRequest(`/me/support-tickets/${ticketId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ message: text }),
      });
      setReplyText((prev) => ({ ...prev, [ticketId]: '' }));
      showToast('Reply sent to Tisuka Concierge Support');
      load();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send support reply.');
    } finally {
      setSendingTicketId(null);
    }
  };

  return (
    <AccountShell title="Customer Support Tickets">
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setErrorMsg('');
          setSubmittingNew(true);
          try {
            await apiRequest('/me/support-tickets', {
              method: 'POST',
              body: JSON.stringify({ subject, orderNumber, message }),
            });
            setSubject('');
            setOrderNumber('');
            setMessage('');
            showToast('Support ticket created');
            load();
          } catch (err: any) {
            setErrorMsg(err?.message || 'Unable to create support ticket.');
          } finally {
            setSubmittingNew(false);
          }
        }}
        className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3"
      >
        <h2 className="font-semibold text-slate-900">Open a Concierge Support Ticket</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <input required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-2 text-sm" />
          <input placeholder="Order Number (optional)" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} className="rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono" />
        </div>
        <textarea required rows={3} placeholder="How can we assist you?" value={message} onChange={(e) => setMessage(e.target.value)} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm" />
        <button disabled={submittingNew} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {submittingNew ? 'Submitting...' : 'Submit Ticket'}
        </button>
      </form>

      <div className="space-y-4">
        {tickets.map((t) => (
          <div key={t.id} className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-slate-900">{t.ticketNumber} — {t.subject}</span>
                {t.orderNumber && (
                  <span className="ml-2 rounded bg-stone-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                    Order {t.orderNumber}
                  </span>
                )}
              </div>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{t.status}</span>
            </div>

            <div className="space-y-2">
              {(t.messages || []).map((m: any) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 text-xs ${
                    m.senderType === 'CUSTOMER'
                      ? 'bg-stone-50 border border-stone-200 text-slate-800'
                      : 'bg-amber-50/70 border border-amber-200 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <strong className="uppercase tracking-wider text-[10px] text-slate-600">
                      {m.senderType === 'CUSTOMER' ? 'You' : 'Concierge Team'}
                    </strong>
                    {m.createdAt && (
                      <span className="text-[11px] text-slate-500">
                        {new Date(m.createdAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap">{m.body}</p>
                </div>
              ))}
            </div>

            {t.status !== 'CLOSED' ? (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  placeholder="Write a follow-up message to support..."
                  value={replyText[t.id] || ''}
                  onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                  className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={sendingTicketId === t.id}
                  onClick={() => handleSendReply(t.id)}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {sendingTicketId === t.id ? 'Sending...' : 'Send Reply'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">This ticket is closed. Open a new ticket above if you need further assistance.</p>
            )}
          </div>
        ))}
      </div>
    </AccountShell>
  );
}
