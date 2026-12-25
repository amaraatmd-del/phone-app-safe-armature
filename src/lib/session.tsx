import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from 'react';

import { backend } from './backend';
import type { Profile } from './types';

type Session = {
  /** undefined: шалгаж байна, null: нэвтрээгүй */
  userId: string | null | undefined;
  profile: Profile | null;
  failed: boolean;
  retry: () => void;
};
const SessionContext = createContext<Session | null>(null);

export function useSession() {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession must be inside SessionProvider');
  return value;
}

export function useProfile() {
  const { profile } = useSession();
  if (!profile) throw new Error('useProfile requires a signed-in user');
  return profile;
}

/** Менежер бүх салбарт, борлуулагч зөвхөн өөрийн салбарт борлуулалт, захиалга бүртгэнэ. */
export const canUseBranch = (p: Profile, branchId: number) => p.role === 'admin' || p.branchId === branchId;

export function SessionProvider({ children }: PropsWithChildren) {
  const [userId, setUserId] = useState<string | null>();
  const [loaded, setLoaded] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => backend.onUserChange(setUserId), []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    backend.getProfile(userId).then(
      (p) => { if (active) { setLoaded(p); setFailed(false); } },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [userId, attempt]);

  const retry = useCallback(() => { setFailed(false); setAttempt((n) => n + 1); }, []);
  const profile = userId && loaded?.id === userId ? loaded : null;
  return <SessionContext value={{ userId, profile, failed, retry }}>{children}</SessionContext>;
}
