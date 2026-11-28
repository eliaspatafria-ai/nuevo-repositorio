import React, { useState } from 'react';
import { Lock, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { t } from '../i18n/translations';
import {
  Language,
  SCHEMA_LIMITS,
  Workspace,
  WorkspaceMember,
  WorkspaceMemberRole,
} from '../types/inventory';

interface TeamViewProps {
  workspace: Workspace;
  ownerName: string;
  ownerEmail: string;
  members: WorkspaceMember[];
  language: Language;
  hasConfirmedBusiness: boolean;
  onAddMember: (
    email: string,
    name: string,
    role: WorkspaceMemberRole
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateRole: (memberId: string, role: WorkspaceMemberRole) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onGoToPlans: () => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  workspace,
  ownerName,
  ownerEmail,
  members,
  language,
  hasConfirmedBusiness,
  onAddMember,
  onUpdateRole,
  onRemoveMember,
  onGoToPlans,
}) => {
  const isEs = language === 'es';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<WorkspaceMemberRole>('editor');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roleLabels: Record<WorkspaceMemberRole, string> = {
    admin: isEs ? 'Administrador' : 'Admin',
    editor: isEs ? 'Editor (entradas/salidas)' : 'Editor (stock updates)',
    viewer: isEs ? 'Solo lectura' : 'Viewer (read-only)',
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await onAddMember(email, name, role);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Error');
      return;
    }
    setName('');
    setEmail('');
    setRole('editor');
  };

  if (!hasConfirmedBusiness) {
    return (
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isEs ? 'Equipo y usuarios' : 'Team & users'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isEs
              ? 'Invita colaboradores con roles de Administrador, Editor o Solo lectura.'
              : 'Invite team members with Admin, Editor, or Read-only permissions.'}
          </p>
        </div>

        <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {isEs ? 'Función exclusiva del Plan Negocio' : 'Business Plan Feature'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            {isEs
              ? 'El acceso multiusuario para tiendas, bodegas y equipos se desbloquea al confirmar una suscripción al Plan Negocio ($7,99/mes).'
              : 'Multi-user team access for shops and warehouses unlocks once a Business Plan ($7.99/mo) subscription is confirmed.'}
          </p>
          <button
            type="button"
            onClick={onGoToPlans}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
          >
            <span>{t(language, 'viewPlansBtn')}</span>
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isEs ? 'Equipo y usuarios' : 'Team & users'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {workspace.name} ·{' '}
          {isEs
            ? 'Gestiona qué personas colaboran en este espacio.'
            : 'Manage collaborators in this inventory workspace.'}
        </p>
      </div>

      {/* Invite Member Form */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
          <UserPlus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <span>{isEs ? 'Agregar colaborador al espacio' : 'Add workspace collaborator'}</span>
        </h2>

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            required
            maxLength={SCHEMA_LIMITS.MEMBER_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isEs ? 'Nombre completo' : 'Full name'}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <input
            type="email"
            required
            maxLength={SCHEMA_LIMITS.MEMBER_EMAIL_MAX}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={isEs ? 'correo@ejemplo.com' : 'email@example.com'}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as WorkspaceMemberRole)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
          >
            <option value="editor">{roleLabels.editor}</option>
            <option value="admin">{roleLabels.admin}</option>
            <option value="viewer">{roleLabels.viewer}</option>
          </select>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {submitting ? '...' : isEs ? 'Agregar usuario' : 'Add user'}
          </button>
        </form>
      </section>

      {/* Members Table */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Users className="w-4 h-4 text-slate-500" />
            <span>
              {isEs ? 'Miembros del espacio' : 'Workspace members'} ({members.length + 1})
            </span>
          </div>
        </div>

        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {/* Owner Row */}
          <li className="px-6 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                {ownerName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {ownerEmail}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400 shrink-0">
              <Shield className="w-3.5 h-3.5" />
              <span>{isEs ? 'Propietario principal' : 'Primary owner'}</span>
            </div>
          </li>

          {members.map((m) => (
            <li
              key={m.id}
              className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {m.memberName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {m.memberEmail} ·{' '}
                  {m.status === 'active'
                    ? isEs
                      ? 'Activo'
                      : 'Active'
                    : isEs
                      ? 'Invitado'
                      : 'Invited'}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={m.role}
                  onChange={(e) => onUpdateRole(m.id, e.target.value as WorkspaceMemberRole)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="admin">{roleLabels.admin}</option>
                  <option value="editor">{roleLabels.editor}</option>
                  <option value="viewer">{roleLabels.viewer}</option>
                </select>
                <button
                  type="button"
                  onClick={() => onRemoveMember(m.id)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  title={t(language, 'delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
