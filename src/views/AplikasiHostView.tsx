import React, { useEffect, useState } from 'react';
import { ArrowLeft, AlertCircle, Cloud, ExternalLink, Loader2 } from 'lucide-react';
import { findAppBySlug } from '../data/appsRegistry';
import { getStoredToken, profileService } from '../utils/api';
import { getActiveToken } from '../utils/fotoweApi';
import { buildWedriveDirectIndexUrl, redirectToWedriveIndex } from '../utils/wedriveApi';
import { AuthUser } from '../types';
import { FotoweFullscreenView } from './FotoweFullscreenView';
import { MusikweFullscreenView } from './MusikweFullscreenView';
import '../styles/fotowe.css';

export interface AplikasiHostViewProps {
  appSlug: string;
  currentUser?: AuthUser | null;
  onBackToHub: () => void;
  onBackToPrevious?: () => void;
  onSessionExpired: () => void;
  onAddToast?: (text: string) => void;
}

export const AplikasiHostView: React.FC<AplikasiHostViewProps> = ({
  appSlug,
  currentUser,
  onBackToHub,
  onBackToPrevious,
  onSessionExpired,
  onAddToast,
}) => {
  const app = findAppBySlug(appSlug);
  const [verifiedAccount, setVerifiedAccount] = useState<{
    id?: string | number;
    email?: string;
    name?: string;
  } | null>(() =>
    currentUser
      ? {
          id: currentUser.id,
          email: currentUser.email,
          name: currentUser.full_name || currentUser.name,
        }
      : null
  );

  // Sync verified identity and validate token cleanly without iframe handshakes
  useEffect(() => {
    if (!app) return;
    const token = getActiveToken() || getStoredToken();
    if (!token) {
      onAddToast?.('Silakan masuk ke akun LaporanWe untuk membuka aplikasi.');
      onSessionExpired();
      return;
    }

    let active = true;
    profileService
      .getProfile()
      .then((res) => {
        if (!active) return;
        if (res && res.success && res.data) {
          setVerifiedAccount({
            id: res.data.id ?? currentUser?.id,
            email: res.data.email ?? currentUser?.email,
            name: res.data.full_name ?? res.data.name ?? currentUser?.full_name ?? currentUser?.name,
          });
        }
      })
      .catch((err: any) => {
        if (!active) return;
        if (err?.status === 401) {
          onAddToast?.('Sesi Anda telah berakhir. Silakan masuk kembali.');
          onSessionExpired();
        }
      });

    return () => {
      active = false;
    };
  }, [app, currentUser?.id, currentUser?.email, onAddToast, onSessionExpired]);

  const activeUserId = verifiedAccount?.id ?? currentUser?.id;
  const activeUserEmail = verifiedAccount?.email ?? currentUser?.email;
  const activeUserName = verifiedAccount?.name ?? currentUser?.full_name ?? currentUser?.name;
  const activeAuthToken = getActiveToken() || getStoredToken() || undefined;

  // For /Aplikasi/Wedrive route, sync localStorage and redirect directly to wedrive/index.php
  useEffect(() => {
    if (!app || app.id !== 'wedrive') return;
    if (!activeAuthToken) return;
    if (!activeUserEmail && !activeUserId) return;

    redirectToWedriveIndex(
      {
        token: activeAuthToken,
        userId: activeUserId,
        name: activeUserName,
        email: activeUserEmail,
      },
      true
    );
  }, [app, activeAuthToken, activeUserId, activeUserName, activeUserEmail]);

  if (!app) {
    return (
      <div className="fotowe-fullscreen-shell items-center justify-center p-6">
        <div className="w-full max-w-[460px] rounded-2xl border border-[rgba(20,20,60,0.12)] bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ff3d6e]/10 text-[#ff3d6e]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="!text-xl !font-extrabold !tracking-tight text-[#1a1446]">
            Aplikasi tidak ditemukan
          </h1>
          <p className="mt-2 text-sm text-[#5d5f75] leading-relaxed">
            Aplikasi &ldquo;{appSlug}&rdquo; belum terdaftar atau tidak tersedia di ekosistem LaporanWe.
          </p>
          <a
            href="/Aplikasi"
            onClick={(e) => {
              e.preventDefault();
              onBackToHub();
            }}
            className="back-laporanwe mt-6 inline-flex"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Kembali ke LaporanWe</span>
          </a>
        </div>
      </div>
    );
  }

  const accountKey = String(activeUserId ?? activeUserEmail ?? 'anon');

  if (app.id === 'musikwe') {
    return (
      <MusikweFullscreenView
        key={`musikwe-${accountKey}`}
        userId={activeUserId}
        userEmail={activeUserEmail}
        userName={activeUserName}
        onBackToLaporanWe={onBackToPrevious || onBackToHub}
      />
    );
  }

  if (app.id === 'wedrive') {
    const directUrl = buildWedriveDirectIndexUrl({
      token: activeAuthToken,
      userId: activeUserId,
      name: activeUserName,
      email: activeUserEmail,
    });

    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#f6f6f7] p-6 text-[#313742]">
        <div className="w-full max-w-[440px] rounded-2xl bg-white p-8 text-center shadow-lg border border-black/5">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2b6fe8]/10 text-[#2b6fe8]">
            <Cloud className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#1f2937]">
            Membuka WEDRIVE...
          </h1>
          <p className="mt-2 text-sm text-[#5d6673] leading-relaxed">
            Menghubungkan akun <strong>{activeUserName || activeUserEmail || 'LaporanWe'}</strong> langsung ke server WEDRIVE.
          </p>
          <div className="mt-5 flex items-center justify-center gap-2 text-xs font-medium text-[#2b6fe8]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Mengalihkan ke WEDRIVE...</span>
          </div>
          <div className="mt-6 flex flex-col gap-2.5">
            <a
              href={directUrl}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2b6fe8] text-white px-5 py-2.5 text-sm font-semibold hover:opacity-95 no-underline"
            >
              <span>Buka WEDRIVE Sekarang</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-black/10 px-5 py-2 text-xs font-semibold text-[#5d6673] hover:bg-black/5 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembali ke Aplikasi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <FotoweFullscreenView
      key={accountKey}
      userId={activeUserId}
      userEmail={activeUserEmail}
      onBackToHub={onBackToHub}
    />
  );
};

export default AplikasiHostView;
