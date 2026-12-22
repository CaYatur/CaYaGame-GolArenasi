/* Oyunun sabit verileri: takım renkleri, kupa rakipleri, güçler. */
(function (root) {
  'use strict';
  const G = root.GOL || (root.GOL = {});
  G.KITS = [
    { shirt: '#c8102e', shorts: '#f3f4f6', sock: '#c8102e', trim: '#ffffff', css: '#ef4444', gk: { shirt: '#16a34a', shorts: '#14532d', sock: '#16a34a', trim: '#ffffff' } },
    { shirt: '#1d4ed8', shorts: '#0f1b3d', sock: '#1d4ed8', trim: '#ffffff', css: '#60a5fa', gk: { shirt: '#f59e0b', shorts: '#1f2937', sock: '#f59e0b', trim: '#111827' } },
  ];
  // Kupa rakipleri: hepsi uydurma. Adları çeviri dosyalarında (club.<id>).
  G.CLUBS = {
    gulls: { shirt: '#e6edf5', shorts: '#1e3a8a', sock: '#e6edf5', trim: '#1e3a8a', css: '#dbe7f5', pattern: 'hoops' },
    pines: { shirt: '#15803d', shorts: '#f3f4f6', sock: '#15803d', trim: '#ffffff', css: '#4ade80', pattern: 'stripes' },
    north: { shirt: '#0d9488', shorts: '#0b3b3a', sock: '#0d9488', trim: '#ffffff', css: '#2dd4bf', pattern: 'sash' },
    wolves: { shirt: '#64748b', shorts: '#0f172a', sock: '#0f172a', trim: '#ffffff', css: '#94a3b8' },
    owls: { shirt: '#6d28d9', shorts: '#111827', sock: '#6d28d9', trim: '#fde68a', css: '#a78bfa', pattern: 'sash' },
    hive: { shirt: '#eab308', shorts: '#111827', sock: '#111827', trim: '#111827', css: '#facc15', pattern: 'stripes' },
    legends: { shirt: '#15171d', shorts: '#15171d', sock: '#15171d', trim: '#fbbf24', css: '#fbbf24', pattern: 'plain' },
  };
  // Kupa turları: zorluk ve süre. Son tur, kupayı kazananlara açılan efsane maçıdır.
  G.CUP = [{ id: 'quarter', diff: 'easy' }, { id: 'semi', diff: 'normal' }, { id: 'final', diff: 'hard' }, { id: 'legend', diff: 'legend' }];
  G.POWER_CSS = { rocket: '#f97316', freeze: '#38bdf8', goal: '#a3e635', turbo: '#facc15', magnet: '#e879f9' };
  if (typeof module === 'object' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
