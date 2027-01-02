import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { API_URL } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useLoadingEffect } from '../context/LoadingContext';

const money = (value) => `$${Number(value || 0).toFixed(2)}`;

const getTodayForInput = () => {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${month}-${day}`;
};

const formatDisplayDate = (value) => {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('es-SV', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export default function Dashboard() {
  const { activeBranchId, activeBranch } = useAuth();
  const today = getTodayForInput();
  const [selectedDate, setSelectedDate] = useState(today);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useLoadingEffect(loading, 'Cargando indicadores...');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    axios.get(`${API_URL}/api/dashboard`, {
      params: {
        branchId: activeBranchId || undefined,
        date: selectedDate || undefined
      }
    }).then((response) => {
      if (active) setData(response.data);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'No se pudieron cargar las métricas.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [activeBranchId, selectedDate]);

  const isToday = selectedDate === today;
  const selectedDateLabel = isToday ? 'hoy' : `el ${formatDisplayDate(selectedDate)}`;

  const topProducts = data?.bestSellingProducts || [];
  const leastProducts = data?.leastSellingProducts || [];
  const chartColors = ['#1D6A5B', '#D18B45', '#4E7B9B', '#B85643', '#75864C'];

  return (
    <main className="mx-auto max-w-7xl p-4 md:p-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-base-300 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Resumen ejecutivo</p>
          <h1 className="mt-1 text-3xl font-semibold">Dashboard</h1>
          <p className="mt-1 text-sm text-base-content/65">
            {isToday
              ? 'Mostrando información del día de hoy'
              : `Mostrando información del ${formatDisplayDate(selectedDate)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="form-control">
            <span className="label-text mb-1 text-xs font-semibold uppercase tracking-wide text-base-content/65">Fecha</span>
            <input
              type="date"
              className="input input-bordered input-sm"
              value={selectedDate}
              max={today}
              onChange={(event) => setSelectedDate(event.target.value || today)}
              aria-label="Seleccionar fecha del dashboard"
            />
          </label>
          {!isToday && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSelectedDate(today)}
            >
              Hoy
            </button>
          )}
          {activeBranch && <p className="text-sm text-base-content/65">Sucursal: <strong>{activeBranch.name}</strong></p>}
        </div>
      </header>

      {error && <div className="alert alert-error mb-5" role="alert">{error}</div>}
      {loading && <p className="py-10 text-center">Cargando indicadores...</p>}
      {!loading && data && <>
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <article className="border-l-4 border-emerald-700 bg-base-200 p-5">
            <p className="text-sm text-base-content/70">Vendido {selectedDateLabel}</p>
            <p className="mt-2 text-3xl font-semibold">{money(data.salesToday)}</p>
            <div className="mt-4 grid grid-cols-3 gap-3 border-t border-base-300 pt-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-base-content/60">Tarjeta</p>
                <p className="mt-0.5 text-lg font-semibold text-primary">{money(data.cardSalesToday)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-base-content/60">Transferencia</p>
                <p className="mt-0.5 text-lg font-semibold text-secondary">{money(data.transferSalesToday)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-base-content/60">Efectivo</p>
                <p className="mt-0.5 text-lg font-semibold">{money(data.cashSalesToday)}</p>
              </div>
            </div>
          </article>
          <article className="border-l-4 border-rose-700 bg-base-200 p-5">
            <p className="text-sm text-base-content/70">Gastado {selectedDateLabel}</p>
            <p className="mt-2 text-3xl font-semibold">{money(data.expensesToday)}</p>
          </article>
        </section>

        <section className="mb-8 grid grid-cols-1 gap-8 xl:grid-cols-2">
          <div className="min-w-0 border-t border-base-300 pt-4">
            <h2 className="mb-4 text-lg font-semibold">Ventas de los últimos 7 días</h2>
            <div className="h-[420px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.weeklySales || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(date) => date.slice(5)} />
                  <YAxis />
                  <Tooltip formatter={(value) => money(value)} />
                  <Bar dataKey="total" name="Ventas" fill="#1D6A5B" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="min-w-0 border-t border-base-300 pt-4">
            <h2 className="mb-4 text-lg font-semibold">Productos más vendidos · 30 días</h2>
            {topProducts.length ? <div className="h-[420px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ left: 18, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" />
                  <YAxis type="category" dataKey="product" width={130} />
                  <Tooltip />
                  <Bar dataKey="quantity" name="Unidades" radius={[0, 3, 3, 0]}>
                    {topProducts.map((item, index) => <Cell key={item.product} fill={chartColors[index % chartColors.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div> : <p className="py-12 text-sm text-base-content/60">Aún no hay ventas en el periodo.</p>}
          </div>
        </section>

        <section className="mb-8 border-t border-base-300 pt-4">
          <h2 className="mb-4 text-lg font-semibold">Productos menos vendidos · 30 días</h2>
          {leastProducts.length ? <div className="h-64 w-full max-w-3xl">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leastProducts} layout="vertical" margin={{ left: 18, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="product" width={120} />
                <Tooltip />
                <Bar dataKey="quantity" name="Unidades" fill="#B85643" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div> : <p className="py-10 text-sm text-base-content/60">Aún no hay ventas en el periodo.</p>}
        </section>

        <section className="mb-8 border-t border-base-300 pt-4">
          <h2 className="mb-4 text-lg font-semibold">Sabores de helado más vendidos · 30 días</h2>
          {data.bestSellingFlavors?.length ? <div className="h-72 w-full max-w-4xl">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.bestSellingFlavors} layout="vertical" margin={{ left: 18, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="flavor" width={140}  interval={0} />
                <Tooltip />
                <Bar dataKey="ballsSold" name="Bolas servidas" fill="#4E7B9B" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div> : <p className="py-10 text-sm text-base-content/60">Aún no hay sabores vendidos en el periodo.</p>}
        </section>

        <section className="border-t border-base-300 pt-4">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Alertas de inventario</h2>
            <span className="text-sm text-base-content/60">Inventario actual · Según los mínimos configurados por producto</span>
          </div>
          {data.inventoryAlerts?.length ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {data.inventoryAlerts.map((alert, index) => (
                <article key={`${alert.kind}-${alert.item}-${alert.branch}-${index}`} className="border-l-4 border-amber-600 bg-base-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{alert.item}</p>
                      <p className="mt-1 text-sm text-base-content/65">{alert.branch} · {alert.kind === 'CYLINDER' ? 'Cilindro' : 'Producto'}</p>
                    </div>
                    <span className="badge badge-warning">Bajo</span>
                  </div>
                  <p className="mt-4 text-sm">
                    Existencia <strong className="text-error">{alert.kind === 'CYLINDER' ? `${Number(alert.current).toFixed(1)}%` : alert.current}</strong>
                    <span className="px-1 text-base-content/50">/</span>
                    mínimo {alert.kind === 'CYLINDER' ? `${Number(alert.threshold).toFixed(1)}%` : alert.threshold}
                  </p>
                </article>
              ))}
            </div>
          ) : <p className="py-8 text-sm text-base-content/60">No hay productos por debajo del mínimo.</p>}
        </section>
      </>}
    </main>
  );
}
