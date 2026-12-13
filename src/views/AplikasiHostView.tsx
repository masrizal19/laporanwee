import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { findAppBySlug } from '../data/appsRegistry';
import { getStoredToken, profileService } from '../utils/api';
import { getActiveToken } from '../utils/fotoweApi';
import {
  postWedriveAuthToFrame,
  syncWedriveSession,
  WEDRIVE_INDEX_ORIGIN,
  WEDRIVE_INDEX_URL,
} from '../utils/wedriveApi';
import { AuthUser } from '../types';
import { FotoweFullscreenView } from './FotoweFullscreenView';
import { MusikweFullscreenView } from './MusikweFullscreenView';
import { WedesainFullscreenView } from './WedesainFullscreenView';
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
  const wedriveIframeRef = useRef<HTMLIFrameElement | null>(null);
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

  // Sync verified identity and validate token cleanly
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

  const pushWedriveAuth = useCallback(() => {
    const session = syncWedriveSession({
      token: activeAuthToken,
      userId: activeUserId,
      name: activeUserName,
      email: activeUserEmail,
    });
    postWedriveAuthToFrame(wedriveIframeRef.current?.contentWindow, session);
  }, [activeAuthToken, activeUserId, activeUserName, activeUserEmail]);

  // Keep /Aplikasi/Wedrive URL clean (strip query params if any), sync storage, and handle postMessage handshake
  useEffect(() => {
    if (!app || app.id !== 'wedrive') return;

    try {
      if (window.location.search && /^\/aplikasi\/wedrive$/i.test(window.location.pathname)) {
        window.history.replaceState({}, '', '/Aplikasi/Wedrive');
      }
    } catch {
      // ignore history errors
    }

    pushWedriveAuth();

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== WEDRIVE_INDEX_ORIGIN && event.origin !== window.location.origin) {
        return;
      }
      const msgType = typeof event.data === 'string' ? event.data : event.data?.type || event.data?.action;
      if (
        msgType === 'WEDRIVE_REQUEST_AUTH' ||
        msgType === 'WEDRIVE_READY' ||
        msgType === 'request_auth'
      ) {
        pushWedriveAuth();
      } else if (
        msgType === 'WEDRIVE_NAVIGATE_BACK' ||
        msgType === 'WEDRIVE_BACK' ||
        msgType === 'LAPORANWE_BACK'
      ) {
        onBackToHub();
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [app, pushWedriveAuth, onBackToHub]);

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
    return (
      <div className="fixed inset-0 z-[60] w-screen h-[100dvh] bg-[#f6f6f7] overflow-hidden">
        <iframe
          ref={wedriveIframeRef}
          key={`wedrive-${accountKey}`}
          src={WEDRIVE_INDEX_URL}
          title="WEDRIVE"
          className="block w-full h-full border-0"
          allow="clipboard-read; clipboard-write"
          onLoad={() => {
            pushWedriveAuth();
            window.setTimeout(pushWedriveAuth, 250);
            window.setTimeout(pushWedriveAuth, 800);
          }}
        />
      </div>
    );
  }

  if (app.id === 'wedesain') {
    return (
      <WedesainFullscreenView
        key={`wedesain-${accountKey}`}
        userId={activeUserId}
        userEmail={activeUserEmail}
        userName={activeUserName}
        onBackToHub={onBackToHub}
      />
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
