'use client';

import { useId, useRef, useState } from 'react';
import './staff.css';

const scopes = [
  ['GLOBAL', 'All operations'],
  ['DEPARTMENT', 'One department'],
  ['KITCHEN', 'One kitchen'],
  ['ZONE', 'One rider zone'],
];

const staffStates = {
  ACTIVE: 'Active',
  DISABLED: 'Disabled',
  INVITED: 'Invited',
  PENDING: 'Invite pending',
};

const employeeActions = {
  REISSUE_INVITE: {
    label: 'New invitation',
    description: 'This replaces the previous invitation. Share the new invitation with this staff member only.',
    confirm: 'Create new invitation',
  },
  REVOKE_SESSIONS: {
    label: 'Revoke sessions',
    description: 'This signs the staff member out everywhere. They can sign in again with their existing access.',
    confirm: 'Revoke sessions',
  },
  DISABLE: {
    label: 'Disable access',
    description: 'This signs the staff member out everywhere and blocks sign-in until access is restored.',
    confirm: 'Disable access',
  },
  ENABLE: {
    label: 'Restore access',
    description: 'This permits sign-in again using the access assignments shown above.',
    confirm: 'Restore access',
  },
};

function isGlobalOwner(session) {
  return session?.grants?.some(grant =>
    grant.roleId.toUpperCase() === 'OWNER' &&
    grant.scope?.type === 'GLOBAL' &&
    (!grant.expiresAt || Date.parse(grant.expiresAt) > Date.now()),
  );
}

function displayDate(value) {
  if (!value) return 'No expiry';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function localDate(value) {
  if (!value) return '';
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function scopeLabel(scope, departments, kitchens, zones) {
  if (scope.type === 'GLOBAL') return 'All operations';
  if (scope.type === 'ZONE') return zones.find(zone => zone.id === scope.id)?.name ?? 'Zone ' + scope.id;
  const list = scope.type === 'DEPARTMENT' ? departments : kitchens;
  const record = list.find(entry => (entry.id ?? entry.kitchenId) === scope.id);
  return record?.name ?? (scope.type === 'KITCHEN' ? 'Kitchen ' : 'Department ') + scope.id;
}

function Badge({ status }) {
  return <span className="staff-badge" data-status={status}>{staffStates[status] ?? status}</span>;
}

function SectionTitle({ title, description, children }) {
  return (
    <div className="staff-title">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}

function FieldActions({ children }) {
  return <div className="staff-actions">{children}</div>;
}

function AccessEditor({ initial, roles, departments, kitchens, zones }) {
  const hint = useId();
  const nextRow = useRef(initial.length);
  const [rows, setRows] = useState(() => initial.map((grant, row) => ({ ...grant, row })));

  function change(row, event) {
    setRows(current => current.map(grant => grant.row === row ? { ...grant, ...event } : grant));
  }

  return (
    <fieldset className="staff-fieldset">
      <legend>Role assignments</legend>
      <p className="staff-help" id={hint}>Choose where each role applies and when it should expire. Expiry uses your device’s time zone.</p>
      {rows.map((grant, index) => (
        <div className="staff-grant-editor" key={grant.row}>
          <div className="staff-grant-heading">
            <strong>Assignment {index + 1}</strong>
            <button type="button" className="staff-text-button" aria-label={`Remove assignment ${index + 1}`}
              onClick={() => setRows(current => current.filter(row => row.row !== grant.row))}>Remove</button>
          </div>
          <div className="staff-form-columns">
            <label>
              Role
              <select aria-label="Role" name="roleId" required value={grant.roleId ?? ''} onChange={event => change(grant.row, { roleId: event.target.value })}>
                <option value="">Select a role</option>
                {roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
            <label>
              Scope
              <select aria-label="Scope" name="scopeType" required value={grant.scope.type}
                onChange={event => change(grant.row, { scope: { type: event.target.value } })}>
                <option value="">Select a scope</option>
                {scopes.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
          </div>
          {grant.scope.type === 'DEPARTMENT' && (
            <label>
              Department
              <select name="scopeId" required value={grant.scope.id ?? ''}
                onChange={event => change(grant.row, { scope: { ...grant.scope, id: event.target.value } })}>
                <option value="">Select a department</option>
                {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            </label>
          )}
          {grant.scope.type === 'KITCHEN' && (
            <label>
              {kitchens.length ? 'Kitchen' : 'Kitchen ID'}
              {kitchens.length ? (
                <select name="scopeId" required value={grant.scope.id ?? ''}
                  onChange={event => change(grant.row, { scope: { ...grant.scope, id: event.target.value } })}>
                  <option value="">Select a kitchen</option>
                  {kitchens.map(kitchen => <option key={kitchen.id ?? kitchen.kitchenId} value={kitchen.id ?? kitchen.kitchenId}>{kitchen.name}</option>)}
                </select>
              ) : (
                <input name="scopeId" required maxLength={128} value={grant.scope.id ?? ''}
                  onChange={event => change(grant.row, { scope: { ...grant.scope, id: event.target.value } })} />
              )}
            </label>
          )}
          {grant.scope.type === 'ZONE' && <label>
            {zones.length ? 'Rider zone' : 'Rider zone ID'}
            {zones.length ? <select name="scopeId" required value={grant.scope.id ?? ''}
              onChange={event => change(grant.row,{scope:{...grant.scope,id:event.target.value}})}>
              <option value="">Select a zone</option>{zones.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
            </select> : <input name="scopeId" required maxLength={100} value={grant.scope.id ?? ''}
              onChange={event => change(grant.row,{scope:{...grant.scope,id:event.target.value}})}/>}
          </label>}
          {!['DEPARTMENT', 'KITCHEN','ZONE'].includes(grant.scope.type) && <input type="hidden" name="scopeId" value="" />}
          <label>
            Expires (optional)
            <input name="expiresAt" type="datetime-local" aria-describedby={hint} defaultValue={localDate(grant.expiresAt)} />
          </label>
        </div>
      ))}
      {!rows.length && <p className="staff-help">No roles assigned.</p>}
      <button type="button" className="staff-add-grant" onClick={() => {
        const row = nextRow.current++;
        setRows(current => [...current, { row, scope: { type: '' } }]);
      }}>Add role assignment</button>
    </fieldset>
  );
}

function readGrants(form) {
  const roleIds = form.getAll('roleId');
  const scopeTypes = form.getAll('scopeType');
  const scopeIds = form.getAll('scopeId');
  const expires = form.getAll('expiresAt');
  return roleIds.map((roleId, index) => {
    const type = scopeTypes[index];
    return {
      roleId,
      scope: type === 'GLOBAL' ? { type } : { type, id: scopeIds[index].trim() },
      expiresAt: expires[index] ? new Date(expires[index]).toISOString() : null,
    };
  });
}

function AccessForm({ employee, roles, departments, kitchens, zones, busy, save, cancel }) {
  const invite = !employee;

  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const grants = readGrants(form);
    const departmentId = form.get('departmentId') || null;
    if (invite) {
      return save({
        action: 'INVITE',
        name: form.get('name').trim(),
        email: form.get('email').trim(),
        departmentId,
        grants,
      });
    }
    return save({ action: 'SET_ACCESS', id: employee.id, departmentId, grants });
  }

  return (
    <form className="staff-form" onSubmit={submit}>
      <fieldset className="staff-fieldset" disabled={busy}>
        {invite && (
          <div className="staff-form-columns">
            <label>Full name<input name="name" autoComplete="name" maxLength={100} required /></label>
            <label>Work email<input name="email" autoComplete="email" type="email" maxLength={254} required /></label>
          </div>
        )}
        <label>
          Department
          <select name="departmentId" defaultValue={employee?.departmentId ?? ''}>
            <option value="">No department</option>
            {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </label>
        <AccessEditor initial={employee?.grants ?? []} {...{roles,departments,kitchens,zones}} />
        <FieldActions>
          <button type="submit" className="primary">{busy ? 'Saving…' : invite ? 'Create invitation' : 'Save access'}</button>
          <button type="button" onClick={cancel}>Cancel</button>
        </FieldActions>
      </fieldset>
    </form>
  );
}

function InviteReceipt({ receipt, close }) {
  const input = useRef(null);
  const [notice, setNotice] = useState('');
  const value = receipt.inviteToken;

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Copied.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setNotice('Selected. Copy it using your device.');
    }
  }

  return (
    <section className="staff-receipt" aria-label="Staff invitation">
      <SectionTitle title="Invitation created" description={`Share this single-use token with ${receipt.employee?.name || 'the staff member'} to enter on the Activation screen. It expires ${displayDate(receipt.expiresAt)}.`}>
        <button type="button" onClick={close}>Dismiss</button>
      </SectionTitle>
      <div className="staff-copy">
        <label>
          Invitation token
          <input ref={input} value={value} readOnly autoComplete="off" spellCheck={false} />
        </label>
        <button type="button" onClick={copy}>Copy token</button>
      </div>
      <p className="staff-help" role="status">{notice}</p>
    </section>
  );
}

function AccessSummary({ employee, departments, roles, kitchens, zones }) {
  const department = departments.find(item => item.id === employee.departmentId);
  return (
    <>
      <dl className="staff-meta">
        <div><dt>Department</dt><dd>{department?.name ?? 'No department'}</dd></div>
        <div><dt>Staff ID</dt><dd>{employee.id}</dd></div>
      </dl>
      <div className="staff-subsection">
        <h3>Role assignments</h3>
        {employee.grants?.length ? (
          <ul className="staff-grant-list">
            {employee.grants.map((grant, index) => (
              <li key={index}>
                <div>
                  <strong>{roles.find(role => role.id === grant.roleId)?.name ?? grant.roleId}</strong>
                  <p>{scopeLabel(grant.scope, departments, kitchens, zones)}</p>
                </div>
                <small>{!grant.expiresAt ? 'No expiry' : (
                  <time dateTime={grant.expiresAt}>
                    {Date.parse(grant.expiresAt) <= Date.now() ? 'Expired ' : 'Expires '}{displayDate(grant.expiresAt)}
                  </time>
                )}</small>
              </li>
            ))}
          </ul>
        ) : <p className="staff-help">No roles assigned.</p>}
      </div>
    </>
  );
}

function EmployeeTools({ employee, busy, action, confirm, choose }) {
  const options = employee.status === 'DISABLED'
    ? ['ENABLE']
    : employee.status === 'ACTIVE'
      ? ['REVOKE_SESSIONS', 'DISABLE']
      : ['REISSUE_INVITE', 'DISABLE'];
  return (
    <div className="staff-subsection">
      <h3>Account controls</h3>
      {action ? (
        <div className="staff-confirm">
          <strong>{employeeActions[action].label} for {employee.name}?</strong>
          <p>{employeeActions[action].description}</p>
          <FieldActions>
            <button type="button" className={action === 'ENABLE' ? 'primary' : 'negative'} disabled={busy} onClick={confirm}>
              {busy ? 'Saving…' : employeeActions[action].confirm}
            </button>
            <button type="button" disabled={busy} onClick={() => choose('')}>Cancel</button>
          </FieldActions>
        </div>
      ) : (
        <FieldActions>
          {options.map(option => (
            <button key={option} type="button" className={option === 'DISABLE' ? 'negative' : undefined}
              disabled={busy} onClick={() => choose(option)}>{employeeActions[option].label}</button>
          ))}
        </FieldActions>
      )}
    </div>
  );
}

function StaffDirectory({ employees, departments, roles, kitchens, zones, session, busy, save }) {
  const [selectedId, select] = useState('');
  const [query, search] = useState('');
  const [status, filter] = useState('');
  const [mode, setMode] = useState('');
  const [action, choose] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [mobileDetail, openDetail] = useState(false);
  const inspector = useRef(null);
  const matches = employees.filter(employee => (
    (!status || employee.status === status) &&
    [employee.name, employee.email, employee.id]
      .some(value => value.toLowerCase().includes(query.trim().toLowerCase()))
  )).sort((a, b) => a.name.localeCompare(b.name));
  const selected = matches.find(employee => employee.id === selectedId) ?? matches[0];
  const statuses = [...new Set(employees.map(employee => employee.status))];

  function open(id, nextMode = '') {
    if (id) select(id);
    setMode(nextMode);
    choose('');
    openDetail(true);
    requestAnimationFrame(() => inspector.current?.focus({ preventScroll: true }));
  }

  async function saveAccess(payload) {
    const result = await save(payload);
    if (!result) return;
    if (result.employee?.id) {
      search('');
      filter('');
    }
    if (result.inviteToken) setReceipt(result);
    open(result.employee?.id ?? selected?.id);
  }

  async function confirmAction() {
    const result = await save({ action, id: selected.id });
    if (!result) return;
    choose('');
    if (result.inviteToken) {
      setReceipt({ ...result, employee: result.employee ?? selected });
    }
  }

  return (
    <section className="staff-admin" aria-label="Staff directory">
      <SectionTitle title="Staff directory" description="Invite staff and manage access to Partner operations.">
        <button type="button" className="primary" disabled={busy} onClick={() => open(null, 'invite')}>Invite staff</button>
      </SectionTitle>
      {receipt && <InviteReceipt key={receipt.inviteToken} receipt={receipt} close={() => setReceipt(null)} />}
      <div className="staff-workspace" data-mobile-detail={mobileDetail}>
        <div className="staff-card staff-directory">
          <div className="staff-filters">
            <label>
              <span className="staff-sr-only">Search staff</span>
              <input type="search" placeholder="Search name or email" value={query} disabled={busy}
                onChange={event => { search(event.target.value); setMode(''); choose(''); }} />
            </label>
            <label>
              <span className="staff-sr-only">Filter by staff status</span>
              <select value={status} disabled={busy}
                onChange={event => { filter(event.target.value); setMode(''); choose(''); }}>
                <option value="">All statuses</option>
                {statuses.map(value => <option key={value} value={value}>{staffStates[value] ?? value}</option>)}
              </select>
            </label>
          </div>
          <div className="staff-directory-list">
            {matches.map(employee => (
              <button type="button" key={employee.id} disabled={busy} aria-pressed={employee === selected && mode !== 'invite'}
                onClick={() => open(employee.id)}>
                <span>
                  <strong>{employee.name}{employee.id === session.employee?.id && <span className="staff-self">You</span>}</strong>
                  <span>{employee.email}</span>
                </span>
                <Badge status={employee.status} />
              </button>
            ))}
            {!matches.length && <p className="staff-empty">{query || status ? 'No staff match these filters.' : 'No staff yet.'}</p>}
          </div>
        </div>
        <section className="staff-card staff-inspector" tabIndex={-1} ref={inspector}
          aria-label={mode === 'invite' ? 'New staff invitation' : selected ? `Access for ${selected.name}` : 'Staff details'}>
          <button type="button" className="staff-back" onClick={() => { openDetail(false); setMode(''); choose(''); }}>Back to staff</button>
          {mode === 'invite' ? (
            <>
              <SectionTitle title="Invite staff" description="Create a single-use invitation for the person who will sign in." />
              <AccessForm key="invite" {...{roles,departments,kitchens,zones,busy}} save={saveAccess} cancel={() => setMode('')} />
            </>
          ) : selected ? (
            <>
              <SectionTitle title={selected.name} description={selected.email}><Badge status={selected.status} /></SectionTitle>
              {mode === 'edit' ? (
                <AccessForm key={selected.id} employee={selected} {...{roles,departments,kitchens,zones,busy}} save={saveAccess} cancel={() => setMode('')} />
              ) : (
                <>
                  <AccessSummary employee={selected} {...{roles,departments,kitchens,zones}} />
                  <FieldActions><button type="button" disabled={busy} onClick={() => open(selected.id, 'edit')}>Edit access</button></FieldActions>
                  <EmployeeTools employee={selected} busy={busy} action={action} choose={choose} confirm={confirmAction} />
                </>
              )}
            </>
          ) : <p className="staff-empty">Select a staff member to review their access.</p>}
        </section>
      </div>
    </section>
  );
}

function permissionName(permission) {
  return permission.toLowerCase().replace(/[_.:-]+/g, ' ').replace(/^./, char => char.toUpperCase());
}

function RoleForm({ role, assignablePermissions, busy, save, cancel }) {
  function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    return save({
      action: 'ROLE',
      ...(role && { id: role.id }),
      name: form.get('name').trim(),
      permissions: form.getAll('permissions'),
    });
  }

  return (
    <form className="staff-form" onSubmit={submit}>
      <fieldset className="staff-fieldset" disabled={busy}>
        <label>Role name<input name="name" required maxLength={80} defaultValue={role?.name} /></label>
        <fieldset className="staff-fieldset">
          <legend>Permissions</legend>
          <p className="staff-help">Select the actions this role needs. Set its scope when assigning it to staff.</p>
          <div className="staff-permissions">
            {assignablePermissions.map(permission => (
              <label className="staff-check" key={permission}>
                <input type="checkbox" name="permissions" value={permission} defaultChecked={role?.permissions.includes(permission)} />
                {permissionName(permission)}
              </label>
            ))}
          </div>
        </fieldset>
        <FieldActions>
          <button type="submit" className="primary">{busy ? 'Saving…' : 'Save role'}</button>
          <button type="button" onClick={cancel}>Cancel</button>
        </FieldActions>
      </fieldset>
    </form>
  );
}

function Departments({ departments, busy, save }) {
  const [adding, setAdding] = useState(false);
  async function add(event) {
    event.preventDefault();
    const result = await save({ action: 'DEPARTMENT', name: new FormData(event.currentTarget).get('name').trim() });
    if (result) setAdding(false);
  }
  return (
    <section className="staff-card staff-inspector">
      <SectionTitle title="Departments" description="Group staff and let role assignments apply to one department.">
        {!adding && <button type="button" disabled={busy} onClick={() => setAdding(true)}>Add department</button>}
      </SectionTitle>
      {adding && (
        <form className="staff-form" onSubmit={add}>
          <fieldset className="staff-fieldset" disabled={busy}>
            <label>Department name<input name="name" maxLength={80} required /></label>
            <FieldActions>
              <button type="submit" className="primary">{busy ? 'Saving…' : 'Save department'}</button>
              <button type="button" onClick={() => setAdding(false)}>Cancel</button>
            </FieldActions>
          </fieldset>
        </form>
      )}
      {departments.length ? (
        <ul className="staff-departments">
          {departments.map(department => <li key={department.id}>{department.name}</li>)}
        </ul>
      ) : !adding && <p className="staff-empty">No departments yet.</p>}
    </section>
  );
}

function RolesDirectory({ roles, departments, assignablePermissions, busy, save }) {
  const [selectedId, select] = useState('');
  const [mode, setMode] = useState('');
  const [mobileDetail, openDetail] = useState(false);
  const inspector = useRef(null);
  const selected = roles.find(role => role.id === selectedId) ?? roles[0];

  function open(id, nextMode = '') {
    if (id) select(id);
    setMode(nextMode);
    openDetail(true);
    requestAnimationFrame(() => inspector.current?.focus({ preventScroll: true }));
  }

  async function saveRole(payload) {
    const result = await save(payload);
    if (result) open(result.role?.id ?? selected?.id);
  }

  return (
    <section className="staff-admin" aria-label="Roles and departments">
      <SectionTitle title="Roles and departments" description="Review permissions and define staff access.">
        <button type="button" className="primary" disabled={busy} onClick={() => open(null, 'new')}>Create role</button>
      </SectionTitle>
      <div className="staff-workspace" data-mobile-detail={mobileDetail}>
        <div className="staff-card staff-directory">
          <div className="staff-directory-list">
            {roles.map(role => (
              <button type="button" key={role.id} disabled={busy} aria-pressed={role === selected && mode !== 'new'}
                onClick={() => open(role.id)}>
                <span><strong>{role.name}</strong><span>{role.builtIn ? 'Built-in role' : 'Custom role'}</span></span>
              </button>
            ))}
            {!roles.length && <p className="staff-empty">No roles yet.</p>}
          </div>
        </div>
        <section className="staff-card staff-inspector" tabIndex={-1} ref={inspector} aria-label="Role details">
          <button type="button" className="staff-back" onClick={() => { openDetail(false); setMode(''); }}>Back to roles</button>
          {mode ? (
            <>
              <SectionTitle title={mode === 'new' ? 'Create role' : `Edit ${selected.name}`} />
              <RoleForm key={mode === 'new' ? 'new' : selected.id} role={mode === 'edit' ? selected : null} assignablePermissions={assignablePermissions}
                busy={busy} save={saveRole} cancel={() => setMode('')} />
            </>
          ) : selected ? (
            <>
              <SectionTitle title={selected.name} description={selected.builtIn ? 'Built-in roles have a fixed set of permissions.' : 'Custom role'}>
                {!selected.builtIn && (
                  <button type="button" disabled={busy} onClick={() => open(selected.id, 'edit')}>Edit role</button>
                )}
              </SectionTitle>
              <div className="staff-subsection">
                <h3>Permissions</h3>
                {selected.permissions.length ? (
                  <ul className="staff-departments">
                    {selected.permissions.map(permission => <li key={permission}>{permissionName(permission)}</li>)}
                  </ul>
                ) : <p className="staff-help">This role has no permissions.</p>}
              </div>
            </>
          ) : <p className="staff-empty">Select a role to review its permissions.</p>}
        </section>
      </div>
      <Departments departments={departments} busy={busy} save={save} />
    </section>
  );
}

export function Staff({ data, page, session, busy, save }) {
  if (!isGlobalOwner(session)) {
    return <p className="staff-empty">Only a global Owner can manage staff, roles and departments.</p>;
  }
  const { employees = [], departments = [], roles = [], assignablePermissions = [], kitchens = [], zones = [] } = data ?? {};
  return page === 'roles' ? (
    <RolesDirectory roles={roles} departments={departments} assignablePermissions={assignablePermissions} busy={busy} save={save} />
  ) : (
    <StaffDirectory {...{employees,departments,roles,kitchens,zones,session,busy,save}} />
  );
}
