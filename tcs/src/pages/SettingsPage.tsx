import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Link2, Server, WifiOff } from 'lucide-react';
import { tcsApi } from '../api';
import type { ConfigInfo, EcommerceTestResult } from '../types';

export default function SettingsPage() {
  const [config, setConfig] = useState<ConfigInfo | null>(null);
  const [testResult, setTestResult] = useState<EcommerceTestResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void tcsApi
      .getConfig()
      .then(setConfig)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to fetch TCS config.'),
      );
  }, []);

  async function runConnectionTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await tcsApi.testEcommerce();
      setTestResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D91F26]">
          System Integration
        </p>
        <h1 className="heading-gradient mt-2 text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
          Courier Settings
        </h1>
        <p className="mt-3 max-w-2xl text-base font-light text-gray-600">
          Inspect server-to-server integration endpoints, shared secret authentication mode, and live E-Commerce connectivity.
        </p>
      </div>

      {error && (
        <div className="rounded-[24px] border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="surface-card space-y-5 p-7">
          <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.2em] text-[#D91F26]">
            <Server className="h-4 w-4" />
            Runtime Configuration
          </div>

          <div className="space-y-4 text-sm">
            <div className="rounded-2xl border border-gray-200 bg-[#F8F9FA] p-4">
              <p className="text-xs text-gray-500">TCS API Port</p>
              <p className="mt-1 font-mono font-semibold text-[#111827]">
                {config ? `http://localhost:${config.port}` : 'Loading…'}
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-[#F8F9FA] p-4">
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <Link2 className="h-3.5 w-3.5" />
                Default E-Commerce Webhook Callback
              </p>
              <p className="mt-1 break-all font-mono text-xs text-[#111827]">
                {config?.webhookUrl || 'Loading…'}
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-[#F8F9FA] p-4">
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <KeyRound className="h-3.5 w-3.5" />
                Shared Secret Auth (`TCS_SHARED_SECRET`)
              </p>
              <p className="mt-1 text-sm font-medium text-[#111827]">
                {config?.authMode === 'env'
                  ? 'Configured via environment variable (secret hidden)'
                  : 'Using local development shared secret (set TCS_SHARED_SECRET in production)'}
              </p>
            </div>
          </div>
        </div>

        <div className="surface-card flex flex-col justify-between border-t-4 border-t-[#D91F26] p-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D91F26]">
              Connectivity Diagnostics
            </p>
            <h2 className="mt-2 text-2xl font-extrabold uppercase tracking-tight text-[#111827]">
              E-Commerce Link Check
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Verify that the TCS backend can reach NEON E-Commerce at{' '}
              <span className="font-mono text-[#111827]">
                {config?.ecommerceHealthUrl || 'http://localhost:3001/api/health'}
              </span>
              .
            </p>

            {testResult && (
              <div
                className={`mt-6 rounded-2xl border p-4 text-sm ${
                  testResult.reachable
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {testResult.reachable ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <WifiOff className="h-4 w-4 text-rose-600" />
                  )}
                  {testResult.reachable
                    ? `Connected (HTTP ${testResult.statusCode} in ${testResult.latencyMs}ms)`
                    : `Unreachable (${testResult.error || 'No response'})`}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={testing}
            onClick={() => void runConnectionTest()}
            className="btn-tcs-pill mt-6 w-full py-3.5 text-sm font-semibold"
          >
            {testing ? 'Testing Connection…' : 'Test E-Commerce Connection'}
          </button>
        </div>
      </div>

      <div className="surface-card p-7">
        <h2 className="mb-4 text-xl font-bold uppercase tracking-wide text-[#111827]">
          REST API Endpoints
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
                <th className="pb-3 pr-4 font-semibold">Endpoint</th>
                <th className="pb-3 pr-4 font-semibold">Auth</th>
                <th className="pb-3 font-semibold">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-mono text-xs text-gray-700">
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#111827]">POST /api/shipments</td>
                <td className="py-3 pr-4 font-semibold text-[#D91F26]">x-api-key</td>
                <td className="py-3 font-sans text-sm text-gray-600">
                  Idempotent shipment booking from e-commerce orders (initial status: Pending).
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#111827]">
                  PATCH /api/shipments/:trackingId/status
                </td>
                <td className="py-3 pr-4 text-gray-500">Dashboard</td>
                <td className="py-3 font-sans text-sm text-gray-600">
                  Simulate status change and dispatch webhook callback to e-commerce.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#111827]">GET /api/track/:query</td>
                <td className="py-3 pr-4 text-gray-500">Public</td>
                <td className="py-3 font-sans text-sm text-gray-600">
                  Retrieve full delivery timeline by Tracking ID or Order ID.
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[#111827]">
                  POST /api/shipments/:trackingId/retry-webhook
                </td>
                <td className="py-3 pr-4 text-gray-500">Dashboard</td>
                <td className="py-3 font-sans text-sm text-gray-600">
                  Re-send latest status callback if e-commerce was offline during update.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
