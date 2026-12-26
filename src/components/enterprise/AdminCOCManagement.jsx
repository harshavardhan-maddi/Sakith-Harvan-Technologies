import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Search, X, Save, RefreshCw, Phone, Mail, Trash2, Loader2, Download } from 'lucide-react';
import {
  getStoredCOCCourses,
  updateCOCCourseDetails,
  INTEREST_STATUSES,
  fetchCourseInterests,
  updateCourseInterestStatus,
  deleteCourseInterest
} from '../../lib/cocStore';
import { confirmAction, notify } from '../../lib/uiDialogs';

const STATUS_STYLE = {
  New: 'bg-blue-50 text-blue-800 border-blue-200',
  Called: 'bg-amber-50 text-amber-800 border-amber-200',
  Joined: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Not interested': 'bg-slate-100 text-slate-700 border-slate-200'
};

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const AdminCOCManagement = () => {
  const [courses, setCourses] = useState(() => getStoredCOCCourses());
  const [subTab, setSubTab] = useState('interests'); // 'interests' | 'courses'
  const [interests, setInterests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setInterests(await fetchCourseInterests());
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(() => document.visibilityState === 'visible' && load(), 30000);
    return () => clearInterval(poll);
  }, [load]);

  const setStatus = async (item, status) => {
    setBusyId(item.id);
    try {
      await updateCourseInterestStatus(item.id, status);
      setInterests((list) => list.map((i) => (i.id === item.id ? { ...i, status } : i)));
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId('');
    }
  };

  const remove = async (item) => {
    const ok = await confirmAction(`Delete the interest form from ${item.name}?`, { title: 'Delete', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    setBusyId(item.id);
    try {
      await deleteCourseInterest(item.id);
      setInterests((list) => list.filter((i) => i.id !== item.id));
    } catch (err) {
      notify(err.message);
    } finally {
      setBusyId('');
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = interests.filter(
    (i) =>
      (statusFilter === 'All' || i.status === statusFilter) &&
      (!q || [i.name, i.email, i.mobile, i.college, i.courseTitle].some((v) => (v || '').toLowerCase().includes(q)))
  );
  const counts = INTEREST_STATUSES.reduce((m, s) => ({ ...m, [s]: interests.filter((i) => i.status === s).length }), {});

  const exportCsv = () => {
    const head = ['Date', 'Name', 'Mobile', 'Email', 'Course', 'College', 'Branch', 'Year', 'Best time', 'Career path', 'Message', 'Status'];
    const rows = filtered.map((i) => [
      i.createdAt ? new Date(i.createdAt).toLocaleString('en-IN') : '',
      i.name, i.mobile, i.email, i.courseTitle, i.college, i.branch, i.year, i.callTime, i.careerRole, i.message, i.status
    ]);
    const csv = [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'course-of-career-interests.csv' });
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveCourse = (e) => {
    e.preventDefault();
    updateCOCCourseDetails(editing.id, { duration: editing.duration, hoursPerWeek: editing.hoursPerWeek });
    setCourses(getStoredCOCCourses());
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Course of Career</h2>
          <p className="text-sm text-slate-600">Students who filled the “I'm interested” form. Call them and update the status.</p>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 text-sm font-semibold">
          {[['interests', `Interested students (${interests.length})`], ['courses', `Courses (${courses.length})`]].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-4 py-2 rounded-lg cursor-pointer ${subTab === id ? 'bg-white text-blue-700 shadow-sm font-bold' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'interests' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <div className="flex flex-wrap gap-2">
              {['All', ...INTEREST_STATUSES].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    statusFilter === s ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {s} {s === 'All' ? `(${interests.length})` : `(${counts[s] || 0})`}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, mobile, college…"
                  className="pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm w-64 max-w-full"
                />
              </div>
              <button type="button" onClick={load} title="Refresh" className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer">
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button type="button" onClick={exportCsv} disabled={!filtered.length} title="Download CSV" className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40">
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>

          {loadError && <p className="text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{loadError}</p>}

          {!loading && filtered.length === 0 && !loadError && (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-sm text-slate-600">
              {interests.length ? 'No students match this filter.' : 'No interest forms yet.'}
            </div>
          )}

          <div className="space-y-3">
            {filtered.map((i) => (
              <div key={i.id} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row gap-4">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-slate-900">{i.name}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_STYLE[i.status] || STATUS_STYLE.New}`}>{i.status}</span>
                    <span className="text-xs text-slate-500">{i.createdAt ? new Date(i.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</span>
                  </div>
                  <p className="text-sm text-slate-800"><span className="font-semibold">{i.courseTitle || 'No course chosen'}</span></p>
                  <p className="text-sm text-slate-600">{[i.college, i.branch, i.year].filter(Boolean).join(' · ')}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <a href={`tel:+91${i.mobile}`} className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline"><Phone className="w-3.5 h-3.5" />{i.mobile}</a>
                    <a href={`mailto:${i.email}`} className="inline-flex items-center gap-1.5 text-blue-700 hover:underline break-all"><Mail className="w-3.5 h-3.5" />{i.email}</a>
                    {i.callTime && <span className="text-slate-600">Best time: {i.callTime}</span>}
                  </div>
                  {i.careerRole && <p className="text-xs text-slate-600">Career path from questions: {i.careerRole}</p>}
                  {i.message && <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">“{i.message}”</p>}
                </div>
                <div className="flex lg:flex-col items-center lg:items-end gap-2 shrink-0">
                  {busyId === i.id ? (
                    <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                  ) : (
                    <>
                      <select
                        value={i.status}
                        onChange={(e) => setStatus(i, e.target.value)}
                        className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-800 bg-white"
                        aria-label="Status"
                      >
                        {INTEREST_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <button type="button" onClick={() => remove(i)} title="Delete" className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'courses' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {courses.map((c) => (
            <div key={c.id} className="rounded-2xl bg-white border border-slate-200 shadow-sm p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-900">{c.shortTitle}</h3>
                <p className="text-sm text-slate-600">{c.duration}</p>
                {c.hoursPerWeek && <p className="text-sm text-slate-600">{c.hoursPerWeek} a week</p>}
              </div>
              <button
                type="button"
                onClick={() => setEditing({ id: c.id, title: c.shortTitle, duration: c.duration || '', hoursPerWeek: c.hoursPerWeek || '' })}
                className="w-full py-2 px-4 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50 text-slate-700 hover:text-blue-700 font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-4 h-4" /> Edit duration
              </button>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="sheet-overlay z-50">
          <form onSubmit={saveCourse} className="sheet-panel bg-white p-6 sm:p-8 border border-slate-200 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">{editing.title}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-800">Duration</span>
              <input value={editing.duration} onChange={(e) => setEditing({ ...editing, duration: e.target.value })} placeholder="e.g. 6 months" className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-800">Time per week</span>
              <input value={editing.hoursPerWeek} onChange={(e) => setEditing({ ...editing, hoursPerWeek: e.target.value })} placeholder="e.g. 6-8 Hours" className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm" />
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="flex-1 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer">
                <Save className="w-4 h-4" /> Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminCOCManagement;
