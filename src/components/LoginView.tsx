import { useState } from 'react';
import { ShieldCheck, Lock, AlertCircle, ArrowRight } from 'lucide-react';
import { useGestionStore } from '../store/useGestionStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export function LoginView() {
  const loginAsEmail = useGestionStore((s) => s.loginAsEmail);
  const authError = useGestionStore((s) => s.authError);
  const authChecking = useGestionStore((s) => s.authChecking);
  const setAuthError = useGestionStore((s) => s.setAuthError);
  const users = useGestionStore((s) => s.users);
  const [email, setEmail] = useState(users[0]?.email || 'admin@nexoliterario.com');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const visibleError = error || authError || '';

  const handleGoogleLogin = async () => {
    setError('');
    setAuthError(null);
    if (isSupabaseConfigured && supabase) {
      setLoading(true);
      const { error: authErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
        },
      });
      if (authErr) {
        setError(authErr.message);
        setLoading(false);
      }
      return;
    }

    const res = loginAsEmail(email);
    if (!res.ok) setError(res.error || 'No autorizado');
  };

  return (
    <div className="min-h-screen bg-[#901D78] nexo-chevron-bg flex flex-col items-center justify-center p-4 gap-6">
      {/* Isologo N de Nexo en blanco, 2.5x, centrado arriba del recuadro */}
      <img
        src="https://nexoliterario.com/assets/img/brand/iso-nexo.png"
        alt="Nexo Editorial"
        draggable={false}
        className="w-[90px] h-[90px] object-contain brightness-0 invert drop-shadow-[0_4px_0_rgba(13,13,15,0.45)] select-none"
      />

      <div className="w-full max-w-md nexo-card-cream p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="flex flex-col leading-none select-none">
            <span className="font-display font-bold tracking-tight text-[24px] text-[#0D0D0F]">
              Nexo <span className="text-[#901D78]">Gestión</span>
            </span>
            <span className="font-mono-nexo text-[9px] uppercase tracking-[0.2em] mt-[3px] text-[#5A5A66]">
              Editorial · Consignación · Stock
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F5D000] border-2 border-[#0D0D0F] font-mono-nexo text-[10px] font-bold uppercase tracking-wider text-[#0D0D0F]">
            <Lock className="w-3 h-3" />
            Acceso restringido al equipo
          </div>
          <p className="text-sm text-[#5A5A66] text-center leading-relaxed">
            Sistema de gestión desarrollado
            <br />
            por <strong className="text-[#0D0D0F]">Fernando Cardozo</strong>
          </p>
        </div>

        {visibleError && (
          <div className="flex items-start gap-2.5 p-3 rounded-[8px] bg-[#F7EAF4] border-2 border-[#901D78] text-xs font-medium text-[#6D145B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{visibleError}</span>
          </div>
        )}

        {!isSupabaseConfigured ? (
          <div className="space-y-3">
            <div className="p-3 rounded-[8px] bg-white border-2 border-[#0D0D0F] text-xs text-[#5A5A66]">
              <strong className="text-[#0D0D0F] block mb-1">Modo local de vista previa</strong>
              Supabase todavía no está conectado en <code className="font-mono-nexo">.env</code>. Ingresá
              con un correo de la lista blanca para probar todo el flujo.
            </div>
            <div>
              <label className="block font-mono-nexo text-[10px] uppercase tracking-wider text-[#5A5A66] mb-1">
                Correo de Google autorizado
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleGoogleLogin()}
                placeholder="tu-correo@gmail.com"
                className="w-full nexo-input px-3 py-2.5 text-sm font-medium"
              />
            </div>
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full nexo-btn nexo-btn-primary py-3 px-4 text-sm flex items-center justify-center gap-2"
            >
              <span>Entrar al panel</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={loading || authChecking}
            onClick={handleGoogleLogin}
            className="w-full nexo-btn nexo-btn-yellow py-3 px-4 text-sm flex items-center justify-center gap-2.5"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>
              {authChecking
                ? 'Verificando cuenta en Supabase...'
                : loading
                ? 'Redirigiendo a Google...'
                : 'Iniciar sesión con Google'}
            </span>
          </button>
        )}

        <div className="pt-2 border-t-2 border-[#0D0D0F]/10 text-center">
          <p className="font-mono-nexo text-[10px] text-[#5A5A66]">
            Solo cuentas activadas por el administrador · RLS activo en BD
          </p>
        </div>
      </div>
    </div>
  );
}
