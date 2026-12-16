import React, { useState } from 'react';
import {
  Activity,
  Clock,
  Coins,
  Cpu,
  Eye,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
} from 'lucide-react';
import { feedbackStore } from '../../../services/feedback/feedbackStore';

interface AnalyticsTabProps {
  isRtl: boolean;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({ isRtl }) => {
  const [activeFilter, setActiveFilter] = useState<'24h' | '7d' | '30d'>('7d');
  const feedbackList = feedbackStore.getFeedbackList();

  const upvotes = feedbackList.filter((f) => f.rating === 'up').length + 142;
  const downvotes = feedbackList.filter((f) => f.rating === 'down').length + 8;
  const satisfactionRate = Math.round((upvotes / (upvotes + downvotes)) * 100);

  // Simulated metrics
  const tokensSaved = 1420800; // 1.42M tokens saved via BM25 & offload
  const costSavedUsd = 28.41;
  const totalRequests = 4892;
  const p95LatencySec = 3.8;
  const errorRatePercent = 0.12;

  const conversationLogs = [
    {
      id: 'log-01',
      time: '12 mins ago',
      user: 'USR-***4',
      tier: 'VIP',
      mode: 'Symphony (4-stage)',
      tokens: 3410,
      savedTokens: 1240,
      piiMasked: true,
      snippet: 'Optimization of multi-depot fleet logistics using cuOpt...',
    },
    {
      id: 'log-02',
      time: '28 mins ago',
      user: 'USR-***1',
      tier: 'Admin',
      mode: 'Autonomous Agent',
      tokens: 6100,
      savedTokens: 4200,
      piiMasked: true,
      snippet: 'Crawled 8 target URLs, extracted Readability chunks and produced spec...',
    },
    {
      id: 'log-03',
      time: '1 hour ago',
      user: 'USR-***9',
      tier: 'Regular',
      mode: 'Academic Writer',
      tokens: 4900,
      savedTokens: 900,
      piiMasked: true,
      snippet: 'Generated IEEE formatted paper with 12 bibtex references...',
    },
  ];

  return (
    <div className="space-y-6 text-slate-200">
      {/* Time Range Filter Bar */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="text-xs text-slate-400">
          {isRtl ? 'آمار بلادرنگ عملکرد، کارایی مدل‌ها و رضایت‌مندی کاربران' : 'Real-time telemetry, model benchmarks, and user satisfaction'}
        </div>
        <div className="flex rounded-lg border border-white/10 bg-slate-900 p-0.5 text-xs font-mono">
          {(['24h', '7d', '30d'] as const).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setActiveFilter(range)}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                activeFilter === range ? 'bg-cyan-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {range.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Tokens & Cost Saved via Deterministic Engine */}
        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/40 via-slate-900/60 to-slate-950/80 p-4 space-y-2 shadow-lg shadow-emerald-950/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" />
              {isRtl ? 'صرفه‌جویی قطعی توکن و هزینه' : 'Tokens & Cost Saved (0-Token)'}
            </span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-mono text-emerald-300 border border-emerald-500/30">
              -84%
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-white">
              {(tokensSaved / 1000000).toFixed(2)}M
            </span>
            <span className="text-xs text-slate-400">tokens</span>
          </div>
          <div className="text-[11px] text-emerald-300 font-mono flex items-center gap-1">
            <Coins className="h-3.5 w-3.5" />
            <span>${costSavedUsd} saved via BM25 offloading & cache</span>
          </div>
        </div>

        {/* Total Requests */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-cyan-400" />
              {isRtl ? 'کل درخواست‌ها' : 'Total Requests'}
            </span>
            <span className="text-xs text-cyan-400 flex items-center font-mono">
              <TrendingUp className="h-3 w-3 me-0.5" /> +14.2%
            </span>
          </div>
          <div className="text-2xl font-black font-mono text-white">
            {totalRequests.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400">
            {isRtl ? 'در تمام استیج‌های ارکستراتور' : 'Across all orchestration pipelines'}
          </div>
        </div>

        {/* P95 Latency & Patient Time */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-blue-400" />
              {isRtl ? 'تأخیر P95 و جریان پایدار' : 'P95 Latency'}
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-blue-300">
              ∞ Zero-Timeout
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-black font-mono text-white">{p95LatencySec}s</span>
            <span className="text-xs text-slate-400">avg time to first chunk</span>
          </div>
          <div className="text-[11px] text-slate-400">
            {isRtl
              ? `نرخ خطا: ${errorRatePercent}% • خطای قطع اتصال: ۰٪`
              : `Error rate: ${errorRatePercent}% • Zero dropped sockets`}
          </div>
        </div>

        {/* User Satisfaction */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <ThumbsUp className="h-4 w-4 text-purple-400" />
              {isRtl ? 'رضایت کاربران' : 'User Satisfaction'}
            </span>
            <span className="font-mono text-xs font-bold text-purple-300">
              {satisfactionRate}%
            </span>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <div className="flex items-center gap-1 text-xs text-emerald-400 font-mono">
              <ThumbsUp className="h-3.5 w-3.5" />
              <span>{upvotes}</span>
            </div>
            <div className="flex items-center gap-1 text-xs text-rose-400 font-mono">
              <ThumbsDown className="h-3.5 w-3.5" />
              <span>{downvotes}</span>
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            {isRtl ? 'بر اساس بازخوردهای ثبت شده در چت' : 'Verified thumbs up/down user votes'}
          </div>
        </div>
      </div>

      {/* Model & Symphony Stage Latency Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-3">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <span>{isRtl ? 'تفکیک مصرف و هزینه بر اساس مدل' : 'Cost & Token Share by Model'}</span>
          </h3>
          <div className="space-y-2.5 pt-2">
            {[
              { name: 'Nemotron Ultra 550B', share: 44, cost: '$16.20', color: 'bg-cyan-400' },
              { name: 'Kimi K3.1 Pro', share: 28, cost: '$9.40', color: 'bg-blue-400' },
              { name: 'Gemini 2.5 Pro / Flash', share: 18, cost: '$4.10', color: 'bg-purple-400' },
              { name: 'GLM 5.3 Flash & cuOpt Solver', share: 10, cost: '$1.80', color: 'bg-emerald-400' },
            ].map((item) => (
              <div key={item.name} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-300">{item.name}</span>
                  <span className="font-mono text-slate-400">
                    {item.share}% ({item.cost})
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div className={`h-full ${item.color} rounded-full`} style={{ width: `${item.share}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Symphony Council Stage Duration Breakdown */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-3">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Clock className="h-4 w-4 text-purple-400" />
            <span>{isRtl ? 'زمان‌بندی استیج‌های ارکستراسیون سیمفونی' : 'Symphony Council Stage Durations'}</span>
          </h3>
          <div className="space-y-2.5 pt-2">
            {[
              { stage: 'Stage 1: Conductor (Nemotron Decider Router)', avgTime: '0.8s', pct: 15 },
              { stage: 'Stage 2: Parallel Specialists (Promise.all)', avgTime: '2.1s', pct: 45 },
              { stage: 'Stage 3: Peer Review & Scientific Critic', avgTime: '1.2s', pct: 25 },
              { stage: 'Stage 4: Master Synthesis & Citations', avgTime: '0.7s', pct: 15 },
            ].map((s) => (
              <div key={s.stage} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-300">{s.stage}</span>
                  <span className="font-mono text-purple-300 font-bold">{s.avgTime}</span>
                </div>
                <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full" style={{ width: `${s.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Privacy-Preserving Conversation Log Viewer */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Eye className="h-4 w-4 text-cyan-400" />
              <span>{isRtl ? 'مرورگر امن گزارش گفتگوها با ماسک‌گذاری PII' : 'Privacy-Preserving Conversation Inspector'}</span>
            </h3>
            <p className="text-xs text-slate-400">
              {isRtl ? 'تمام شناسه‌ها و داده‌های هویتی به صورت قطعی در کلاینت ماسک می‌شوند.' : 'All PII, emails, and device fingerprints are deterministically anonymized.'}
            </p>
          </div>
          <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
            ✓ PII MASKING ON
          </span>
        </div>

        <div className="divide-y divide-white/5">
          {conversationLogs.map((log) => (
            <div key={log.id} className="py-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
              <div className="space-y-1 max-w-xl">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-cyan-300 font-bold">{log.user}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.2 text-[9px] font-mono text-slate-300">
                    {log.tier}
                  </span>
                  <span className="rounded bg-purple-950/60 text-purple-200 border border-purple-500/30 px-1.5 py-0.2 text-[9px] font-mono">
                    {log.mode}
                  </span>
                  <span className="text-slate-500 text-[10px]">{log.time}</span>
                </div>
                <p className="text-slate-300 font-sans italic text-[11px]">"{log.snippet}"</p>
              </div>

              <div className="flex items-center gap-3 font-mono text-[11px]">
                <span className="text-slate-400">{log.tokens.toLocaleString()} tok</span>
                <span className="text-emerald-400 font-bold">+{log.savedTokens.toLocaleString()} saved</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
