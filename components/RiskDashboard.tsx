'use client'

import { useState } from 'react'
import type { IntelligenceBrief } from '@/types'
import RiskScore from './RiskScore'

interface RiskDashboardProps {
  brief: IntelligenceBrief
}

function SeverityBadge({ severity }: { severity: string }) {
  const colors: Record<string, string> = {
    LOW: 'bg-success/15 text-success border-success/20',
    MEDIUM: 'bg-warning/15 text-warning border-warning/20',
    HIGH: 'bg-danger/15 text-danger border-danger/20',
  }
  return (
    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${colors[severity.toUpperCase()] || colors.MEDIUM}`}>
      {severity.toUpperCase()}
    </span>
  )
}

export default function RiskDashboard({ brief }: RiskDashboardProps) {
  const [expandedAgents, setExpandedAgents] = useState<Set<number>>(new Set())

  const toggleAgent = (index: number) => {
    setExpandedAgents(prev => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

  return (
    <div className="space-y-8">
      {/* Risk Score Hero */}
      <div className="flex justify-center py-8 fade-up">
        <RiskScore score={brief.riskScore} level={brief.riskLevel} />
      </div>

      {/* 3-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* COLUMN 1 — THREAT SIGNALS */}
        <div className="space-y-4 fade-up" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="material-symbols-outlined text-danger text-lg">warning</span>
            <h3 className="font-label text-xs tracking-[0.2em] uppercase font-semibold text-danger">
              Threat Signals
            </h3>
          </div>

          {brief.threats.length > 0 ? (
            brief.threats.map((threat, i) => (
              <div
                key={i}
                className="bg-surface-container-low border-l-2 border-danger/60 pl-4 pr-4 py-3 rounded-r-lg fade-up"
                style={{ animationDelay: `${160 + i * 40}ms` }}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h4 className="text-sm font-bold text-on-surface leading-tight">{threat.title}</h4>
                  <SeverityBadge severity={threat.severity} />
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">{threat.description}</p>
              </div>
            ))
          ) : (
            <p className="font-mono text-xs text-outline-variant">NO_THREATS_DETECTED</p>
          )}
        </div>

        {/* COLUMN 2 — OPPORTUNITIES */}
        <div className="space-y-4 fade-up" style={{ animationDelay: '200ms' }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="material-symbols-outlined text-success text-lg">trending_up</span>
            <h3 className="font-label text-xs tracking-[0.2em] uppercase font-semibold text-success">
              Opportunities
            </h3>
          </div>

          {brief.opportunities.length > 0 ? (
            brief.opportunities.map((opp, i) => (
              <div
                key={i}
                className="bg-surface-container-low border-l-2 border-success/60 pl-4 pr-4 py-3 rounded-r-lg fade-up"
                style={{ animationDelay: `${240 + i * 40}ms` }}
              >
                <h4 className="text-sm font-bold text-on-surface mb-1 leading-tight">{opp.title}</h4>
                <p className="text-xs text-on-surface-variant leading-relaxed">{opp.description}</p>
              </div>
            ))
          ) : (
            <p className="font-mono text-xs text-outline-variant">NO_OPPORTUNITIES_FOUND</p>
          )}
        </div>

        {/* COLUMN 3 — BRIEF */}
        <div className="space-y-4 fade-up" style={{ animationDelay: '280ms' }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="material-symbols-outlined text-primary text-lg">description</span>
            <h3 className="font-label text-xs tracking-[0.2em] uppercase font-semibold text-primary">
              Executive Brief
            </h3>
          </div>

          {/* Summary */}
          <div className="bg-surface-container-low p-4 rounded-lg border border-outline-variant/10">
            <p className="text-sm text-on-surface leading-relaxed">{brief.summary}</p>
          </div>

          {/* Recommendation */}
          <div className="bg-primary-container/10 border border-primary/20 p-4 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-primary text-sm" style={{ fontSize: '16px' }}>
                lightbulb
              </span>
              <span className="font-label text-[10px] tracking-[0.2em] uppercase font-semibold text-primary">
                Recommendation
              </span>
            </div>
            <p className="text-sm text-on-surface font-medium leading-relaxed">
              {brief.recommendation}
            </p>
          </div>
        </div>
      </div>

      {/* AGENT INTELLIGENCE ACCORDION */}
      <div className="mt-8 fade-up" style={{ animationDelay: '360ms' }}>
        <div className="flex items-center gap-2 mb-4">
          <span className="material-symbols-outlined text-primary text-lg">hub</span>
          <h3 className="font-label text-xs tracking-[0.2em] uppercase font-semibold text-on-surface-variant">
            Agent Intelligence
          </h3>
        </div>

        <div className="space-y-2">
          {brief.agents.map((agent, i) => (
            <div key={i} className="border border-outline-variant/20 rounded-lg overflow-hidden">
              <button
                onClick={() => toggleAgent(i)}
                className="w-full flex items-center justify-between px-4 py-3 bg-surface-container-lowest hover:bg-surface-container-low transition-colors"
                id={`agent-accordion-${i}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${agent.status === 'done' ? 'bg-success' : agent.status === 'error' ? 'bg-danger' : 'bg-outline-variant'}`} />
                  <span className="font-mono text-xs uppercase tracking-wider text-on-surface">
                    {agent.name}
                  </span>
                  {agent.duration !== undefined && (
                    <span className="font-mono text-[10px] text-outline-variant">
                      {agent.duration}s
                    </span>
                  )}
                </div>
                <span className="material-symbols-outlined text-outline-variant text-lg transition-transform" style={{
                  transform: expandedAgents.has(i) ? 'rotate(180deg)' : 'rotate(0deg)',
                }}>
                  expand_more
                </span>
              </button>

              {expandedAgents.has(i) && (
                <div className="bg-surface-container-lowest border-t border-outline-variant/10 p-4">
                  <pre className="font-mono text-xs text-on-surface-variant leading-relaxed whitespace-pre-wrap break-words overflow-x-auto max-h-64 overflow-y-auto">
                    {agent.output || 'No output available'}
                  </pre>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Generated timestamp */}
      <div className="text-center pt-4 pb-8">
        <p className="font-mono text-[10px] text-outline-variant tracking-wider uppercase">
          Intelligence Generated: {new Date(brief.generatedAt).toLocaleString()} UTC
        </p>
      </div>
    </div>
  )
}
