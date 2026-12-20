import React, { createContext } from 'react';

export const AppCtx = createContext({ user: null, notify: () => {}, whatsappChannelUrl: '' });

export const go = (path) => { window.location.hash = path.startsWith('/') ? path : `/${path}`; };

export const fmtDate = (d) => {
  if (!d) return '—';
  try { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return '—'; }
};

export const fmtDateTime = (d) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  } catch { return '—'; }
};

export function Btn({ children, variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-blue-900 hover:bg-blue-800 text-white',
    success: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    danger: 'bg-rose-600 hover:bg-rose-700 text-white',
    amber: 'bg-amber-500 hover:bg-amber-600 text-white',
    light: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
  };
  return (
    <button
      {...props}
      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition ${styles[variant] || styles.primary} ${className}`}
    >
      {children}
    </button>
  );
}

export function Card({ title, right, children, className = '' }) {
  return (
    <div className={`bg-white rounded-xl border border-slate-200 shadow-sm ${className}`}>
      {(title || right) && (
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          {title && <h3 className="font-bold text-slate-800 text-sm">{title}</h3>}
          {right}
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
}

export function Badge({ children, tone = 'slate' }) {
  const map = {
    slate: 'bg-slate-100 text-slate-700',
    blue: 'bg-blue-100 text-blue-800',
    green: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    rose: 'bg-rose-100 text-rose-800',
    purple: 'bg-purple-100 text-purple-800'
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${map[tone] || map.slate}`}>
      {children}
    </span>
  );
}

export function Empty({ children }) {
  return <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">{children}</div>;
}
