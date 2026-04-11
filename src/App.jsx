import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsPDF from 'jspdf';

const STORAGE_KEY = 'cobranza_pro_local_v2';
const SESSION_KEY = 'cobranza_pro_session';

const demoUsers = [
  { id: 'U1', name: 'Administrador', email: 'admin@demo.com', password: '123456', role: 'admin' },
  { id: 'U2', name: 'Cobrador 1', email: 'cobrador@demo.com', password: '123456', role: 'cobrador' },
];

const seedData = {
  clients: [
    {
      id: 'CL-1001',
      fullName: 'Juan Pérez Ríos',
      documentNumber: '71234567',
      phone1: '987654321',
      phone2: '956111222',
      address: 'Jr. Comercio 123',
      district: 'Callería',
      city: 'Pucallpa',
      businessName: 'Bodega Don Juan',
      occupation: 'Comerciante',
      monthlyIncome: 2800,
      collectionAddress: 'Bodega Don Juan - Jr. Comercio 123',
      collectionZone: 'Centro',
      routeCode: 'RUTA-01',
      gpsLink: 'https://maps.google.com/?q=-8.3791,-74.5539',
      paymentPreference: 'Efectivo',
      reference1Name: 'María Gómez',
      reference1Phone: '955000111',
      reference2Name: 'Carlos Díaz',
      reference2Phone: '944555666',
      notes: 'Cliente puntual.',
      clientPhotoUrl: '',
      fraudRisk: 'bajo',
    },
  ],
  loans: [],
  payments: [],
};

function currency(n) {
  return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(n || 0));
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function nowStamp() {
  return new Date().toLocaleString('es-PE');
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function diffDays(a, b) {
  const d1 = new Date(a + 'T00:00:00');
  const d2 = new Date(b + 'T00:00:00');
  return Math.floor((d2 - d1) / (1000 * 60 * 60 * 24));
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function buildSchedule({ principal, interestRate, collectionDays, startDate }) {
  const p = Number(principal || 0);
  const r = Number(interestRate || 0) / 100;
  const n = Number(collectionDays || 1);
  const total = Number((p + p * r).toFixed(2));
  const base = Number((total / n).toFixed(2));
  const rows = [];

  for (let i = 1; i <= n; i += 1) {
    rows.push({
      installmentNo: i,
      dueDate: addDays(startDate, i - 1),
      amountDue: i === n ? Number((total - base * (n - 1)).toFixed(2)) : base,
      amountPaid: 0,
      paymentDate: '',
      method: '',
      note: '',
      status: 'pendiente',
    });
  }

  return {
    total,
    installment: base,
    rows,
  };
}

function rowsToCsv(rows) {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((row) => headers.map((h) => esc(row[h])).join(','))].join('\n');
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedData;
    const parsed = JSON.parse(raw);
    return {
      clients: parsed.clients || [],
      loans: parsed.loans || [],
      payments: parsed.payments || [],
    };
  } catch {
    return seedData;
  }
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export default function App() {
  const initial = loadState();
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [clients, setClients] = useState(initial.clients);
  const [loans, setLoans] = useState(initial.loans);
  const [payments, setPayments] = useState(initial.payments);
  const [tab, setTab] = useState('dashboard');
  const [search, setSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState(initial.clients[0]?.id || '');
  const [paymentDraft, setPaymentDraft] = useState({ loanId: '', installmentNo: '', method: 'Efectivo', note: '' });

  const clientPhotoRef = useRef(null);
  const receiptRef = useRef(null);

  const [loginForm, setLoginForm] = useState({ email: 'admin@demo.com', password: '123456' });
  const [loginError, setLoginError] = useState('');

  const [clientForm, setClientForm] = useState({
    fullName: '',
    documentNumber: '',
    phone1: '',
    phone2: '',
    address: '',
    district: '',
    city: 'Pucallpa',
    businessName: '',
    occupation: '',
    monthlyIncome: '',
    collectionAddress: '',
    collectionZone: '',
    routeCode: '',
    gpsLink: '',
    paymentPreference: 'Efectivo',
    reference1Name: '',
    reference1Phone: '',
    reference2Name: '',
    reference2Phone: '',
    notes: '',
    clientPhotoUrl: '',
    fraudRisk: 'medio',
  });

  const [loanForm, setLoanForm] = useState({
    clientId: initial.clients[0]?.id || '',
    principal: '',
    interestRate: '',
    collectionDays: '24',
    startDate: todayStr(),
    collectorAssigned: 'Cobrador 1',
    purpose: 'Capital de trabajo',
    installmentPaymentMethod: 'Efectivo',
    disbursementMethod: 'Efectivo',
    guaranteeType: 'Sin garantía',
  });

  useEffect(() => {
    saveState({ clients, loans, payments });
  }, [clients, loans, payments]);

  useEffect(() => {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  }, [session]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.fullName, c.documentNumber, c.phone1, c.routeCode, c.businessName].join(' ').toLowerCase().includes(q)
    );
  }, [clients, search]);

  const selectedClient = useMemo(() => clients.find((c) => c.id === selectedClientId) || null, [clients, selectedClientId]);

  const dueTodayList = useMemo(() => {
    return loans.flatMap((loan) => {
      const client = clients.find((c) => c.id === loan.clientId);
      return loan.schedule
        .filter((r) => r.status !== 'pagado' && r.dueDate <= todayStr())
        .map((row) => ({ loan, client, row }));
    });
  }, [loans, clients]);

  const dashboard = useMemo(() => {
    const placed = loans.reduce((sum, l) => sum + Number(l.principal || 0), 0);
    const collected = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const overdue = dueTodayList.filter((x) => x.row.dueDate < todayStr()).length;
    return { placed, collected, overdue, clients: clients.length };
  }, [loans, payments, dueTodayList, clients.length]);

  function handleLogin(e) {
    e.preventDefault();
    const user = demoUsers.find((u) => u.email === loginForm.email && u.password === loginForm.password);
    if (!user) {
      setLoginError('Credenciales inválidas. Usa los datos demo del README.');
      return;
    }
    setLoginError('');
    setSession(user);
  }

  function logout() {
    setSession(null);
  }

  async function handleClientPhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    setClientForm((prev) => ({ ...prev, clientPhotoUrl: dataUrl }));
  }

  function createClient(e) {
    e.preventDefault();
    if (!clientForm.fullName || !clientForm.documentNumber || !clientForm.phone1) return;
    const duplicateDoc = clients.some((c) => c.documentNumber === clientForm.documentNumber);
    const duplicatePhone = clients.some((c) => c.phone1 === clientForm.phone1 || c.phone2 === clientForm.phone1);
    const client = {
      ...clientForm,
      id: `CL-${1000 + clients.length + 1}`,
      monthlyIncome: Number(clientForm.monthlyIncome || 0),
      fraudRisk: duplicateDoc || duplicatePhone ? 'alto' : clientForm.fraudRisk,
    };
    setClients((prev) => [client, ...prev]);
    setSelectedClientId(client.id);
    setLoanForm((prev) => ({ ...prev, clientId: client.id }));
    setTab('perfil');
    setClientForm({
      fullName: '', documentNumber: '', phone1: '', phone2: '', address: '', district: '', city: 'Pucallpa',
      businessName: '', occupation: '', monthlyIncome: '', collectionAddress: '', collectionZone: '', routeCode: '',
      gpsLink: '', paymentPreference: 'Efectivo', reference1Name: '', reference1Phone: '', reference2Name: '',
      reference2Phone: '', notes: '', clientPhotoUrl: '', fraudRisk: 'medio',
    });
  }

  function createLoan(e) {
    e.preventDefault();
    if (!loanForm.clientId || !loanForm.principal || !loanForm.interestRate || !loanForm.collectionDays) return;
    const schedule = buildSchedule(loanForm);
    const client = clients.find((c) => c.id === loanForm.clientId);
    const loan = {
      id: `PR-${2000 + loans.length + 1}`,
      clientId: loanForm.clientId,
      principal: Number(loanForm.principal),
      interestRate: Number(loanForm.interestRate),
      collectionDays: Number(loanForm.collectionDays),
      startDate: loanForm.startDate,
      installmentAmount: schedule.installment,
      totalToCollect: schedule.total,
      collectorAssigned: loanForm.collectorAssigned,
      purpose: loanForm.purpose,
      installmentPaymentMethod: loanForm.installmentPaymentMethod,
      disbursementMethod: loanForm.disbursementMethod,
      guaranteeType: loanForm.guaranteeType,
      status: 'vigente',
      renewalCount: 0,
      schedule: schedule.rows,
      clientName: client?.fullName || '',
    };
    setLoans((prev) => [loan, ...prev]);
    setTab('prestamos');
  }

  function registerPayment({ loanId, installmentNo, method, note }) {
    const loan = loans.find((l) => l.id === loanId);
    const client = clients.find((c) => c.id === loan?.clientId);
    if (!loan) return;
    const row = loan.schedule.find((r) => r.installmentNo === Number(installmentNo));
    if (!row || row.status === 'pagado') return;

    const payment = {
      id: `PG-${3000 + payments.length + 1}`,
      loanId,
      installmentNo: Number(installmentNo),
      clientId: loan.clientId,
      clientName: client?.fullName || '',
      amount: row.amountDue,
      method,
      note,
      date: todayStr(),
      createdAt: nowStamp(),
    };

    setPayments((prev) => [payment, ...prev]);
    setLoans((prev) => prev.map((l) => {
      if (l.id !== loanId) return l;
      const updatedSchedule = l.schedule.map((item) => item.installmentNo === Number(installmentNo)
        ? { ...item, amountPaid: item.amountDue, paymentDate: todayStr(), method, note, status: 'pagado' }
        : item);
      const allPaid = updatedSchedule.every((i) => i.status === 'pagado');
      return { ...l, schedule: updatedSchedule, status: allPaid ? 'cancelado' : l.status };
    }));

    setPaymentDraft({ loanId, installmentNo: String(installmentNo), method: 'Efectivo', note: '' });
    receiptRef.current = payment;
  }

  function exportClientsCsv() {
    downloadFile('clientes.csv', rowsToCsv(clients), 'text/csv;charset=utf-8');
  }

  function exportPaymentsCsv() {
    downloadFile('pagos.csv', rowsToCsv(payments), 'text/csv;charset=utf-8');
  }

  function printReceipt(payment) {
    if (!payment) return;
    const loan = loans.find((l) => l.id === payment.loanId);
    const client = clients.find((c) => c.id === payment.clientId);
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('Comprobante de pago', 14, 18);
    doc.setFontSize(11);
    const lines = [
      `Fecha: ${payment.date}`,
      `Cliente: ${payment.clientName}`,
      `Documento: ${client?.documentNumber || '-'}`,
      `Préstamo: ${payment.loanId}`,
      `Cuota: ${payment.installmentNo}`,
      `Monto: ${currency(payment.amount)}`,
      `Método: ${payment.method}`,
      `Cobrador: ${session?.name || 'Sistema'}`,
      `Ruta: ${client?.routeCode || '-'}`,
      `Lugar de cobro: ${client?.collectionAddress || client?.address || '-'}`,
      `Observación: ${payment.note || '-'}`,
      `Total préstamo: ${currency(loan?.totalToCollect || 0)}`,
    ];
    let y = 32;
    lines.forEach((line) => {
      doc.text(line, 14, y);
      y += 8;
    });
    doc.save(`recibo-${payment.id}.pdf`);
  }

  function resetDemoData() {
    if (!window.confirm('Se borrarán clientes, préstamos y pagos locales.')) return;
    setClients(seedData.clients);
    setLoans([]);
    setPayments([]);
    setSelectedClientId(seedData.clients[0]?.id || '');
  }

  if (!session) {
    return (
      <div className="login-shell">
        <div className="login-card">
          <h1>Cobranza Pro</h1>
          <p>Sistema local listo para operar hoy mismo.</p>
          <form onSubmit={handleLogin} className="grid gap-12">
            <label>
              <span>Email</span>
              <input value={loginForm.email} onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))} />
            </label>
            <label>
              <span>Contraseña</span>
              <input type="password" value={loginForm.password} onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))} />
            </label>
            {loginError && <div className="error-box">{loginError}</div>}
            <button className="primary" type="submit">Ingresar</button>
          </form>
          <div className="hint-box">
            <strong>Demo admin:</strong> admin@demo.com / 123456
            <br />
            <strong>Demo cobrador:</strong> cobrador@demo.com / 123456
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>Cobranza Pro</h1>
          <p>Administra clientes, rutas, préstamos diarios, pagos y comprobantes.</p>
        </div>
        <div className="topbar-actions">
          <span className="pill">{session.role}</span>
          <span className="pill">{session.name}</span>
          <button className="secondary" onClick={logout}>Salir</button>
        </div>
      </header>

      <section className="stats-grid">
        <StatCard label="Capital colocado" value={currency(dashboard.placed)} />
        <StatCard label="Cobrado" value={currency(dashboard.collected)} />
        <StatCard label="Cuotas vencidas" value={String(dashboard.overdue)} />
        <StatCard label="Clientes" value={String(dashboard.clients)} />
      </section>

      <nav className="tabs">
        {['dashboard', 'clientes', 'perfil', 'prestamos', 'cobranzas', 'reportes'].map((name) => (
          <button key={name} className={tab === name ? 'tab active' : 'tab'} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
      </nav>

      {tab === 'dashboard' && (
        <section className="grid-2">
          <article className="card">
            <h2>Cobranza del día</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Cliente</th><th>Ruta</th><th>Cuota</th><th>Vence</th><th>Monto</th><th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {dueTodayList.length === 0 && <tr><td colSpan="6">No hay pagos pendientes hoy.</td></tr>}
                  {dueTodayList.map(({ loan, client, row }) => (
                    <tr key={`${loan.id}-${row.installmentNo}`}>
                      <td>{client?.fullName}</td>
                      <td>{client?.routeCode || '-'}</td>
                      <td>{row.installmentNo}</td>
                      <td>{row.dueDate}</td>
                      <td>{currency(row.amountDue)}</td>
                      <td>
                        <button
                          className="primary small"
                          onClick={() => registerPayment({ loanId: loan.id, installmentNo: row.installmentNo, method: loan.installmentPaymentMethod, note: 'Pago rápido' })}
                        >
                          Pagar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="card">
            <h2>Operación rápida</h2>
            <ul className="checklist">
              <li>Registrar cliente con foto y ubicación.</li>
              <li>Crear préstamo con cronograma diario.</li>
              <li>Asignar ruta y cobrador.</li>
              <li>Registrar pago y descargar comprobante PDF.</li>
              <li>Exportar clientes y pagos a CSV.</li>
            </ul>
            {receiptRef.current && (
              <div className="receipt-box">
                <strong>Último pago:</strong> {receiptRef.current.clientName} - {currency(receiptRef.current.amount)}
                <div className="row gap-8 top-8">
                  <button className="secondary small" onClick={() => printReceipt(receiptRef.current)}>Descargar PDF</button>
                </div>
              </div>
            )}
          </article>
        </section>
      )}

      {tab === 'clientes' && (
        <section className="grid-2">
          <article className="card">
            <h2>Nuevo cliente</h2>
            <form onSubmit={createClient} className="form-grid">
              <Field label="Nombre completo" value={clientForm.fullName} onChange={(v) => setClientForm((p) => ({ ...p, fullName: v }))} />
              <Field label="DNI" value={clientForm.documentNumber} onChange={(v) => setClientForm((p) => ({ ...p, documentNumber: v }))} />
              <Field label="Celular" value={clientForm.phone1} onChange={(v) => setClientForm((p) => ({ ...p, phone1: v }))} />
              <Field label="Celular alterno" value={clientForm.phone2} onChange={(v) => setClientForm((p) => ({ ...p, phone2: v }))} />
              <Field label="Domicilio" value={clientForm.address} onChange={(v) => setClientForm((p) => ({ ...p, address: v }))} />
              <Field label="Distrito" value={clientForm.district} onChange={(v) => setClientForm((p) => ({ ...p, district: v }))} />
              <Field label="Ciudad" value={clientForm.city} onChange={(v) => setClientForm((p) => ({ ...p, city: v }))} />
              <Field label="Negocio" value={clientForm.businessName} onChange={(v) => setClientForm((p) => ({ ...p, businessName: v }))} />
              <Field label="Ocupación" value={clientForm.occupation} onChange={(v) => setClientForm((p) => ({ ...p, occupation: v }))} />
              <Field label="Ingreso mensual" type="number" value={clientForm.monthlyIncome} onChange={(v) => setClientForm((p) => ({ ...p, monthlyIncome: v }))} />
              <Field label="Lugar de cobro" value={clientForm.collectionAddress} onChange={(v) => setClientForm((p) => ({ ...p, collectionAddress: v }))} />
              <Field label="Zona" value={clientForm.collectionZone} onChange={(v) => setClientForm((p) => ({ ...p, collectionZone: v }))} />
              <Field label="Código de ruta" value={clientForm.routeCode} onChange={(v) => setClientForm((p) => ({ ...p, routeCode: v }))} />
              <Field label="Google Maps" value={clientForm.gpsLink} onChange={(v) => setClientForm((p) => ({ ...p, gpsLink: v }))} />
              <SelectField label="Método preferido" value={clientForm.paymentPreference} onChange={(v) => setClientForm((p) => ({ ...p, paymentPreference: v }))} options={['Efectivo', 'Yape', 'Plin', 'Transferencia']} />
              <SelectField label="Riesgo" value={clientForm.fraudRisk} onChange={(v) => setClientForm((p) => ({ ...p, fraudRisk: v }))} options={['bajo', 'medio', 'alto']} />
              <Field label="Referencia 1" value={clientForm.reference1Name} onChange={(v) => setClientForm((p) => ({ ...p, reference1Name: v }))} />
              <Field label="Tel. referencia 1" value={clientForm.reference1Phone} onChange={(v) => setClientForm((p) => ({ ...p, reference1Phone: v }))} />
              <Field label="Referencia 2" value={clientForm.reference2Name} onChange={(v) => setClientForm((p) => ({ ...p, reference2Name: v }))} />
              <Field label="Tel. referencia 2" value={clientForm.reference2Phone} onChange={(v) => setClientForm((p) => ({ ...p, reference2Phone: v }))} />
              <label className="field full">
                <span>Observaciones</span>
                <textarea value={clientForm.notes} onChange={(e) => setClientForm((p) => ({ ...p, notes: e.target.value }))} />
              </label>
              <label className="field full">
                <span>Foto del cliente</span>
                <input ref={clientPhotoRef} type="file" accept="image/*" onChange={handleClientPhotoChange} />
              </label>
              <div className="full row gap-8">
                <button className="primary" type="submit">Guardar cliente</button>
                {clientForm.clientPhotoUrl && <img src={clientForm.clientPhotoUrl} alt="cliente" className="preview" />}
              </div>
            </form>
          </article>

          <article className="card">
            <div className="row between center bottom-12">
              <h2>Base de clientes</h2>
              <button className="secondary small" onClick={exportClientsCsv}>Exportar CSV</button>
            </div>
            <input className="search" placeholder="Buscar por nombre, DNI, celular o ruta" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="table-wrap top-12">
              <table>
                <thead>
                  <tr>
                    <th>ID</th><th>Cliente</th><th>DNI</th><th>Celular</th><th>Ruta</th><th>Perfil</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((client) => (
                    <tr key={client.id}>
                      <td>{client.id}</td>
                      <td>{client.fullName}</td>
                      <td>{client.documentNumber}</td>
                      <td>{client.phone1}</td>
                      <td>{client.routeCode || '-'}</td>
                      <td>
                        <button className="secondary small" onClick={() => { setSelectedClientId(client.id); setTab('perfil'); }}>
                          Ver perfil
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      )}

      {tab === 'perfil' && (
        <section className="card">
          {!selectedClient ? <p>No hay cliente seleccionado.</p> : (
            <div className="profile-grid">
              <div>
                {selectedClient.clientPhotoUrl ? <img src={selectedClient.clientPhotoUrl} alt={selectedClient.fullName} className="profile-photo" /> : <div className="profile-empty">Sin foto</div>}
                <h2>{selectedClient.fullName}</h2>
                <div className="pill-row">
                  <span className="pill">{selectedClient.routeCode || 'Sin ruta'}</span>
                  <span className="pill">{selectedClient.fraudRisk}</span>
                </div>
              </div>
              <div className="profile-info">
                <MiniData label="DNI" value={selectedClient.documentNumber} />
                <MiniData label="Celular" value={selectedClient.phone1} />
                <MiniData label="Domicilio" value={selectedClient.address} />
                <MiniData label="Lugar de cobro" value={selectedClient.collectionAddress || '-'} />
                <MiniData label="Zona" value={selectedClient.collectionZone || '-'} />
                <MiniData label="Negocio" value={selectedClient.businessName || '-'} />
                <MiniData label="Ingreso" value={currency(selectedClient.monthlyIncome || 0)} />
                <MiniData label="Pago preferido" value={selectedClient.paymentPreference || '-'} />
                <MiniData label="Referencia 1" value={`${selectedClient.reference1Name || '-'} ${selectedClient.reference1Phone ? `• ${selectedClient.reference1Phone}` : ''}`} />
                <MiniData label="Referencia 2" value={`${selectedClient.reference2Name || '-'} ${selectedClient.reference2Phone ? `• ${selectedClient.reference2Phone}` : ''}`} />
                <MiniData label="Observaciones" value={selectedClient.notes || '-'} />
                <div className="mini-card">
                  <div className="mini-label">Mapa</div>
                  {selectedClient.gpsLink ? <a href={selectedClient.gpsLink} target="_blank" rel="noreferrer">Abrir Google Maps</a> : <div>-</div>}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {tab === 'prestamos' && (
        <section className="grid-2">
          <article className="card">
            <h2>Nuevo préstamo</h2>
            <form onSubmit={createLoan} className="form-grid">
              <SelectField label="Cliente" value={loanForm.clientId} onChange={(v) => setLoanForm((p) => ({ ...p, clientId: v }))} options={clients.map((c) => ({ label: `${c.fullName} - ${c.documentNumber}`, value: c.id }))} />
              <Field label="Monto prestado" type="number" value={loanForm.principal} onChange={(v) => setLoanForm((p) => ({ ...p, principal: v }))} />
              <Field label="Tasa de interés (%)" type="number" value={loanForm.interestRate} onChange={(v) => setLoanForm((p) => ({ ...p, interestRate: v }))} />
              <Field label="Días de cobranza" type="number" value={loanForm.collectionDays} onChange={(v) => setLoanForm((p) => ({ ...p, collectionDays: v }))} />
              <Field label="Fecha de inicio" type="date" value={loanForm.startDate} onChange={(v) => setLoanForm((p) => ({ ...p, startDate: v }))} />
              <Field label="Cobrador asignado" value={loanForm.collectorAssigned} onChange={(v) => setLoanForm((p) => ({ ...p, collectorAssigned: v }))} />
              <Field label="Destino del préstamo" value={loanForm.purpose} onChange={(v) => setLoanForm((p) => ({ ...p, purpose: v }))} />
              <SelectField label="Pago cuota diaria" value={loanForm.installmentPaymentMethod} onChange={(v) => setLoanForm((p) => ({ ...p, installmentPaymentMethod: v }))} options={['Efectivo', 'Yape', 'Plin', 'Transferencia']} />
              <SelectField label="Desembolso" value={loanForm.disbursementMethod} onChange={(v) => setLoanForm((p) => ({ ...p, disbursementMethod: v }))} options={['Efectivo', 'Yape', 'Plin', 'Transferencia']} />
              <SelectField label="Garantía" value={loanForm.guaranteeType} onChange={(v) => setLoanForm((p) => ({ ...p, guaranteeType: v }))} options={['Sin garantía', 'Moto', 'Electrodoméstico', 'Pagaré']} />
              <div className="full"><button className="primary" type="submit">Crear préstamo</button></div>
            </form>
          </article>

          <article className="card">
            <h2>Préstamos activos</h2>
            <div className="stack gap-12 top-12">
              {loans.length === 0 && <p>No hay préstamos registrados.</p>}
              {loans.map((loan) => {
                const client = clients.find((c) => c.id === loan.clientId);
                const paid = loan.schedule.reduce((sum, x) => sum + Number(x.amountPaid || 0), 0);
                const pending = Math.max(loan.totalToCollect - paid, 0);
                return (
                  <div key={loan.id} className="loan-card">
                    <div className="row between center">
                      <div>
                        <strong>{loan.id}</strong>
                        <div className="muted">{client?.fullName} • {currency(loan.principal)} • cuota {currency(loan.installmentAmount)}</div>
                        <div className="tiny">Ruta: {client?.routeCode || '-'} • Cobro: {client?.collectionAddress || client?.address || '-'}</div>
                      </div>
                      <span className="pill">{loan.status}</span>
                    </div>
                    <div className="loan-metrics">
                      <MiniData label="Total" value={currency(loan.totalToCollect)} />
                      <MiniData label="Cobrado" value={currency(paid)} />
                      <MiniData label="Pendiente" value={currency(pending)} />
                      <MiniData label="Cuotas" value={String(loan.collectionDays)} />
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        </section>
      )}

      {tab === 'cobranzas' && (
        <section className="card">
          <div className="row between center bottom-12">
            <h2>Panel de cobranza diaria</h2>
            <button className="secondary small" onClick={exportPaymentsCsv}>Exportar pagos CSV</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Cliente</th><th>Teléfono</th><th>Ruta</th><th>Lugar</th><th>Préstamo</th><th>Cuota</th><th>Atraso</th><th>Monto</th><th>Pago</th><th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {dueTodayList.length === 0 && <tr><td colSpan="10">No hay cobranzas pendientes.</td></tr>}
                {dueTodayList.map(({ loan, client, row }) => (
                  <tr key={`${loan.id}-${row.installmentNo}`}>
                    <td>{client?.fullName}</td>
                    <td>{client?.phone1}</td>
                    <td>{client?.routeCode || '-'}</td>
                    <td>{client?.collectionAddress || client?.address || '-'}</td>
                    <td>{loan.id}</td>
                    <td>{row.installmentNo}</td>
                    <td>{Math.max(diffDays(row.dueDate, todayStr()), 0)}</td>
                    <td>{currency(row.amountDue)}</td>
                    <td>{loan.installmentPaymentMethod}</td>
                    <td>
                      <div className="stack gap-8">
                        <button
                          className="primary small"
                          onClick={() => registerPayment({ loanId: loan.id, installmentNo: row.installmentNo, method: loan.installmentPaymentMethod, note: 'Pago desde panel' })}
                        >
                          Cobrar
                        </button>
                        {client?.gpsLink && <a href={client.gpsLink} target="_blank" rel="noreferrer">Mapa</a>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'reportes' && (
        <section className="grid-2">
          <article className="card">
            <h2>Pagos registrados</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th><th>Fecha</th><th>Cliente</th><th>Préstamo</th><th>Cuota</th><th>Monto</th><th>Método</th><th>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 && <tr><td colSpan="8">Aún no hay pagos registrados.</td></tr>}
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{payment.id}</td>
                      <td>{payment.date}</td>
                      <td>{payment.clientName}</td>
                      <td>{payment.loanId}</td>
                      <td>{payment.installmentNo}</td>
                      <td>{currency(payment.amount)}</td>
                      <td>{payment.method}</td>
                      <td><button className="secondary small" onClick={() => printReceipt(payment)}>PDF</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="card">
            <h2>Herramientas</h2>
            <div className="stack gap-12">
              <button className="secondary" onClick={exportClientsCsv}>Exportar clientes CSV</button>
              <button className="secondary" onClick={exportPaymentsCsv}>Exportar pagos CSV</button>
              <button className="danger" onClick={resetDemoData}>Reiniciar datos demo</button>
              <div className="hint-box">
                Esta versión opera hoy en modo local. Para usarla online con base de datos real, sigue el README y conecta Firebase + Vercel.
              </div>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function SelectField({ label, value, onChange, options }) {
  const normalized = options.map((option) => typeof option === 'string' ? ({ label: option, value: option }) : option);
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {normalized.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

function StatCard({ label, value }) {
  return (
    <article className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </article>
  );
}

function MiniData({ label, value }) {
  return (
    <div className="mini-card">
      <div className="mini-label">{label}</div>
      <div>{value}</div>
    </div>
  );
}
