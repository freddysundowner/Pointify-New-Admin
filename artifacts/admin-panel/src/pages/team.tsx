import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { Copy, Plus, Shuffle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Group = { title: string; items: { key: string; label: string }[] };
type Role = { id: string; name: string; permissions: string[]; members: number };
type Member = { id: string; name: string; email: string; active: boolean; roleId: string | null; roleName: string; createdAt: string | null };

const SUPER = "super";

const send = <T,>(url: string, method: string, body?: unknown) =>
  customFetch<T>(url, {
    method,
    responseType: "json",
    ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });

const problem = (error: unknown) => {
  const data = (error as { data?: { message?: string } } | null)?.data;
  return data?.message || (error as Error)?.message || "Please try again";
};

const copy = (value: string) =>
  navigator.clipboard.writeText(value).then(
    () => toast({ title: "Copied" }),
    () => toast({ variant: "destructive", title: "Select the text and copy it" }),
  );

// readable, no look-alike characters
const makePassword = () => {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => letters[b % letters.length]).join("");
};

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

export default function Team() {
  const queryClient = useQueryClient();
  const catalog = useQuery({ queryKey: ["team-catalog"], queryFn: () => send<{ groups: Group[] }>("/api/team/catalog", "GET") });
  const roles = useQuery({ queryKey: ["team-roles"], queryFn: () => send<{ data: Role[] }>("/api/team/roles", "GET") });
  const members = useQuery({ queryKey: ["team-members"], queryFn: () => send<{ data: Member[] }>("/api/team/members", "GET") });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["team-roles"] });
    queryClient.invalidateQueries({ queryKey: ["team-members"] });
  };

  const [person, setPerson] = useState<Member | "new" | null>(null);
  const [passwordFor, setPasswordFor] = useState<Member | null>(null);
  const [role, setRole] = useState<Role | "new" | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);

  const removeRole = useMutation({
    mutationFn: (r: Role) => send(`/api/team/roles/${r.id}`, "DELETE"),
    onSuccess: () => {
      toast({ title: "Role deleted" });
      setDeleting(null);
      refresh();
    },
    onError: (error) => {
      toast({ variant: "destructive", title: "Could not delete the role", description: problem(error) });
      setDeleting(null);
    },
  });

  const list = members.data?.data ?? [];
  const roleList = roles.data?.data ?? [];

  return (
    <div className="space-y-4 md:space-y-6">
      <PageHeader title="Team" description="The people who work in this admin, and what each role may do. Only super admins see this page." />

      <Tabs defaultValue="people">
        <TabsList>
          <TabsTrigger value="people">People</TabsTrigger>
          <TabsTrigger value="roles">Roles</TabsTrigger>
        </TabsList>

        <TabsContent value="people" className="space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => setPerson("new")} disabled={!roles.data}>
              <Plus className="mr-1 h-4 w-4" />
              Add person
            </Button>
          </div>
          {members.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : members.isError ? (
            <p className="text-sm text-destructive">Could not load the team: {problem(members.error)}</p>
          ) : (
            list.map((m) => (
              <Card key={m.id} className="page-card">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      <span className="truncate">{m.name}</span>
                      <Badge variant={m.roleId ? "secondary" : "default"}>{m.roleName}</Badge>
                      {!m.active && <Badge variant="destructive">Switched off</Badge>}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">{m.email}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPerson(m)}>Edit</Button>
                    <Button variant="outline" size="sm" onClick={() => setPasswordFor(m)}>Reset password</Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="roles" className="space-y-3">
          <div className="flex justify-end">
            <Button onClick={() => setRole("new")} disabled={!catalog.data}>
              <Plus className="mr-1 h-4 w-4" />
              Add role
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            A super admin can do everything and is the only one who manages the team. Every other person gets exactly what their role ticks.
          </p>
          {roles.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            roleList.map((r) => (
              <Card key={r.id} className="page-card">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{r.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {r.permissions.length} permission{r.permissions.length === 1 ? "" : "s"} · {r.members} {r.members === 1 ? "person" : "people"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setRole(r)} disabled={!catalog.data}>Edit</Button>
                    <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDeleting(r)}>Delete</Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {person && (
        <PersonForm
          key={person === "new" ? "new" : person.id}
          existing={person === "new" ? null : person}
          roles={roleList}
          onClose={() => setPerson(null)}
          onSaved={() => {
            setPerson(null);
            refresh();
          }}
        />
      )}
      {passwordFor && <PasswordForm member={passwordFor} onClose={() => setPasswordFor(null)} />}
      {role && catalog.data && (
        <RoleForm
          key={role === "new" ? "new" : role.id}
          existing={role === "new" ? null : role}
          groups={catalog.data.groups}
          onClose={() => setRole(null)}
          onSaved={() => {
            setRole(null);
            refresh();
          }}
        />
      )}

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>A role that people still have cannot be deleted. Move them to another role first.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" disabled={removeRole.isPending} onClick={() => deleting && removeRole.mutate(deleting)}>
              {removeRole.isPending ? "Deleting…" : "Delete role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PasswordField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Temporary password</Label>
      <div className="flex gap-2">
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} className="font-mono" autoComplete="off" />
        <Button type="button" variant="outline" size="icon" aria-label="Make a password" onClick={() => onChange(makePassword())}>
          <Shuffle className="h-4 w-4" />
        </Button>
        <Button type="button" variant="outline" size="icon" aria-label="Copy the password" disabled={!value} onClick={() => copy(value)}>
          <Copy className="h-4 w-4" />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">At least 8 characters. Give it to them yourself; it is not emailed.</p>
    </div>
  );
}

function PersonForm({ existing, roles, onClose, onSaved }: { existing: Member | null; roles: Role[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [roleId, setRoleId] = useState<string>(existing ? existing.roleId ?? SUPER : "");
  const [password, setPassword] = useState(existing ? "" : makePassword());
  const [active, setActive] = useState(existing?.active ?? true);

  const save = useMutation({
    mutationFn: () => {
      const picked = roleId === SUPER ? null : roleId;
      return existing
        ? send(`/api/team/members/${existing.id}`, "PUT", { name: name.trim(), roleId: picked, active })
        : send("/api/team/members", "POST", { name: name.trim(), email: email.trim(), password, roleId: picked });
    },
    onSuccess: () => {
      toast({ title: existing ? "Saved" : "Person added", description: existing ? undefined : `Give ${email.trim()} their password. They sign in at this same page.` });
      onSaved();
    },
    onError: (error) => toast({ variant: "destructive", title: "Could not save", description: problem(error) }),
  });

  const ready = name.trim() && roleId && (existing || (email.trim() && password.length >= 8));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : "Add a person"}</DialogTitle>
          <DialogDescription>{existing ? "Changes apply within a minute, even if they are signed in." : "They sign in to the admin with their email and the password you set."}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Name</Label>
            <Input id="p-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          </div>
          {!existing && (
            <div className="space-y-1.5">
              <Label htmlFor="p-email">Email</Label>
              <Input id="p-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="p-role">Role</Label>
            <select id="p-role" className={selectClass} value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              <option value="" disabled>Choose a role…</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
              <option value={SUPER}>Super admin (everything, including the team)</option>
            </select>
          </div>
          {!existing && <PasswordField id="p-password" value={password} onChange={setPassword} />}
          {existing && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border p-3 text-sm">
              <span>
                <span className="block font-medium">Allowed to sign in</span>
                <span className="text-xs text-muted-foreground">Switch off when someone leaves. Their account is kept.</span>
              </span>
              <Switch checked={active} onCheckedChange={setActive} />
            </label>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !ready}>
            {save.isPending ? "Saving…" : existing ? "Save changes" : "Add person"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PasswordForm({ member, onClose }: { member: Member; onClose: () => void }) {
  const [password, setPassword] = useState(makePassword());
  const save = useMutation({
    mutationFn: () => send(`/api/team/members/${member.id}/password`, "POST", { password }),
    onSuccess: () => {
      toast({ title: "Password changed", description: `Give ${member.name} the new password.` });
      onClose();
    },
    onError: (error) => toast({ variant: "destructive", title: "Could not change it", description: problem(error) }),
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset password for {member.name}</DialogTitle>
          <DialogDescription>Their old password stops working at once.</DialogDescription>
        </DialogHeader>
        <PasswordField id="r-password" value={password} onChange={setPassword} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || password.length < 8}>
            {save.isPending ? "Saving…" : "Change password"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoleForm({ existing, groups, onClose, onSaved }: { existing: Role | null; groups: Group[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(existing?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(existing?.permissions ?? []);
  const toggle = (keys: string[], on: boolean) => setChosen((now) => (on ? [...new Set([...now, ...keys])] : now.filter((k) => !keys.includes(k))));

  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), permissions: chosen };
      return existing ? send(`/api/team/roles/${existing.id}`, "PUT", body) : send("/api/team/roles", "POST", body);
    },
    onSuccess: () => {
      toast({ title: "Saved", description: existing ? "People with this role get the change within a minute." : undefined });
      onSaved();
    },
    onError: (error) => toast({ variant: "destructive", title: "Could not save the role", description: problem(error) }),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{existing ? `Edit ${existing.name}` : "Add a role"}</DialogTitle>
          <DialogDescription>Tick what people with this role may do. Anything not ticked is refused.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="role-name">Role name</Label>
            <Input id="role-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Support, Sales, Finance…" />
          </div>
          {groups.map((group) => {
            const keys = group.items.map((i) => i.key);
            const all = keys.every((k) => chosen.includes(k));
            return (
              <div key={group.title} className="space-y-2 rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">{group.title}</p>
                  <button type="button" className="text-xs text-primary hover:underline" onClick={() => toggle(keys, !all)}>
                    {all ? "Clear" : "Select all"}
                  </button>
                </div>
                {group.items.map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-start gap-2 text-sm">
                    <Checkbox className="mt-0.5" checked={chosen.includes(item.key)} onCheckedChange={(on) => toggle([item.key], Boolean(on))} />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !name.trim()}>
            {save.isPending ? "Saving…" : existing ? "Save changes" : "Add role"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
