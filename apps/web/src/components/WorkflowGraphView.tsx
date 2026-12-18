'use client';

import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Circle,
  RefreshCw,
  GitBranch,
} from 'lucide-react';
import { formatDateTimeID } from '@/lib/format';

export interface WorkflowNode {
  id: string;
  type: string;
  comment?: string;
  status: 'SUCCEEDED' | 'RUNNING' | 'FAILED' | 'NOT_VISITED';
  enteredAt?: string;
  exitedAt?: string;
  input?: unknown;
  output?: unknown;
  level: number;
  column: number;
}

export interface WorkflowEdge {
  from: string;
  to: string;
  label?: string;
  traversed: boolean;
}

export interface WorkflowGraphData {
  executionArn: string;
  executionName: string;
  stateMachineName: string;
  status: string;
  startDate?: string;
  stopDate?: string;
  startAt: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

const NODE_W = 200;
const NODE_H = 54;
const COL_GAP = 42;
const ROW_GAP = 56;
const PAD_X = 32;
const PAD_TOP = 64;

const STATUS_COLORS: Record<
  WorkflowNode['status'],
  { fill: string; stroke: string; text: string; badge: string; label: string }
> = {
  SUCCEEDED: {
    fill: '#dcfce7',
    stroke: '#16a34a',
    text: '#14532d',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    label: 'Berhasil',
  },
  RUNNING: {
    fill: '#e0f2fe',
    stroke: '#0284c7',
    text: '#0c4a6e',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    label: 'Berjalan',
  },
  FAILED: {
    fill: '#ffe4e6',
    stroke: '#e11d48',
    text: '#881337',
    badge: 'bg-rose-100 text-rose-800 border-rose-200',
    label: 'Gagal',
  },
  NOT_VISITED: {
    fill: '#f8fafc',
    stroke: '#cbd5e1',
    text: '#475569',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    label: 'Tidak Dilewati',
  },
};

export function WorkflowGraphView({
  data,
  loading,
  onRefresh,
}: {
  data: WorkflowGraphData;
  loading?: boolean;
  onRefresh?: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(data.startAt || null);

  const layout = useMemo(() => {
    const byLevel = new Map<number, WorkflowNode[]>();
    let maxLevel = 0;
    let maxCols = 1;

    for (const node of data.nodes) {
      const arr = byLevel.get(node.level) ?? [];
      arr.push(node);
      byLevel.set(node.level, arr);
      if (node.level > maxLevel) maxLevel = node.level;
    }

    for (const arr of byLevel.values()) {
      arr.sort((a, b) => a.column - b.column);
      if (arr.length > maxCols) maxCols = arr.length;
    }

    const totalWidth = Math.max(
      520,
      maxCols * NODE_W + (maxCols - 1) * COL_GAP + PAD_X * 2
    );

    const positions = new Map<string, { x: number; y: number }>();

    for (const [lvl, arr] of byLevel.entries()) {
      const rowWidth = arr.length * NODE_W + (arr.length - 1) * COL_GAP;
      const startX = (totalWidth - rowWidth) / 2;
      const y = PAD_TOP + lvl * (NODE_H + ROW_GAP);
      arr.forEach((node, idx) => {
        positions.set(node.id, {
          x: startX + idx * (NODE_W + COL_GAP),
          y,
        });
      });
    }

    const totalHeight = PAD_TOP + (maxLevel + 1) * (NODE_H + ROW_GAP) + 36;
    const startPos = positions.get(data.startAt);
    const startCenterX = startPos ? startPos.x + NODE_W / 2 : totalWidth / 2;

    return { positions, totalWidth, totalHeight, startCenterX };
  }, [data]);

  const selectedNode = data.nodes.find((n) => n.id === selectedId) ?? null;

  const execStatusClass =
    data.status === 'SUCCEEDED'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : data.status === 'RUNNING'
      ? 'bg-sky-100 text-sky-800 border-sky-200'
      : 'bg-rose-100 text-rose-800 border-rose-200';

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <GitBranch className="w-5 h-5 text-emerald-800" />
          <div>
            <h3 className="font-semibold text-slate-900">
              Alur Persetujuan (AWS Step Functions — Graph View)
            </h3>
            <p className="text-xs text-slate-500 font-mono">{data.executionName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${execStatusClass}`}
          >
            {data.status}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          )}
        </div>
      </div>

      {/* Body: Graph + Step Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        {/* Left: SVG Graph */}
        <div className="lg:col-span-2 p-4 overflow-x-auto bg-slate-50/50">
          <svg
            width={layout.totalWidth}
            height={layout.totalHeight}
            className="mx-auto select-none"
          >
            <defs>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#16a34a" />
              </marker>
              <marker
                id="arrow-idle"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
              </marker>
            </defs>

            {/* START Node */}
            <circle
              cx={layout.startCenterX}
              cy={22}
              r={16}
              fill="#fef3c7"
              stroke="#d97706"
              strokeWidth={1.5}
            />
            <text
              x={layout.startCenterX}
              y={26}
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#92400e"
            >
              START
            </text>
            <line
              x1={layout.startCenterX}
              y1={38}
              x2={layout.startCenterX}
              y2={PAD_TOP - 3}
              stroke="#16a34a"
              strokeWidth={2}
              markerEnd="url(#arrow-active)"
            />

            {/* Edges */}
            {data.edges.map((edge, idx) => {
              const from = layout.positions.get(edge.from);
              const to = layout.positions.get(edge.to);
              if (!from || !to) return null;

              const x1 = from.x + NODE_W / 2;
              const y1 = from.y + NODE_H;
              const x2 = to.x + NODE_W / 2;
              const y2 = to.y - 3;
              const midY = (y1 + y2) / 2;
              const pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={edge.traversed ? '#16a34a' : '#cbd5e1'}
                    strokeWidth={edge.traversed ? 2.2 : 1.4}
                    markerEnd={edge.traversed ? 'url(#arrow-active)' : 'url(#arrow-idle)'}
                  />
                  {edge.label && (
                    <g>
                      <rect
                        x={(x1 + x2) / 2 - 36}
                        y={midY - 9}
                        width={72}
                        height={16}
                        rx={4}
                        fill="#ffffff"
                        stroke="#e2e8f0"
                      />
                      <text
                        x={(x1 + x2) / 2}
                        y={midY + 2}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#64748b"
                      >
                        {edge.label.length > 13 ? `${edge.label.slice(0, 12)}…` : edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* State Nodes */}
            {data.nodes.map((node) => {
              const pos = layout.positions.get(node.id);
              if (!pos) return null;
              const st = STATUS_COLORS[node.status];
              const isSelected = selectedId === node.id;

              return (
                <g
                  key={node.id}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => setSelectedId(node.id)}
                  className="cursor-pointer"
                >
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx={10}
                    fill={st.fill}
                    stroke={isSelected ? '#0f172a' : st.stroke}
                    strokeWidth={isSelected ? 2.5 : 1.6}
                    strokeDasharray={node.status === 'NOT_VISITED' ? '4 3' : undefined}
                  />
                  <text x={12} y={19} fontSize="10" fill="#64748b" fontWeight="500">
                    {node.type} state
                  </text>
                  <text x={12} y={39} fontSize="12" fill={st.text} fontWeight="700">
                    {node.id.length > 23 ? `${node.id.slice(0, 22)}…` : node.id}
                  </text>
                  <circle
                    cx={NODE_W - 18}
                    cy={NODE_H / 2}
                    r={7}
                    fill={st.stroke}
                    opacity={node.status === 'NOT_VISITED' ? 0.35 : 0.9}
                  />
                </g>
              );
            })}
          </svg>

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-3 mt-2 border-t border-slate-200/70 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Berhasil
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" /> Berjalan
            </span>
            <span className="inline-flex items-center gap-1.5">
              <XCircle className="w-3.5 h-3.5 text-rose-600" /> Gagal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Circle className="w-3.5 h-3.5 text-slate-400" /> Tidak Dilewati
            </span>
          </div>
        </div>

        {/* Right: Step Details Panel */}
        <div className="p-5 bg-white text-sm space-y-3">
          <h4 className="font-semibold text-slate-900">Detail Langkah</h4>
          {!selectedNode ? (
            <p className="text-xs text-slate-500">
              Klik salah satu kotak langkah pada grafik untuk melihat detail input & output.
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                <p className="font-mono font-bold text-slate-900 break-all">{selectedNode.id}</p>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                    {selectedNode.type}
                  </span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded border font-semibold ${
                      STATUS_COLORS[selectedNode.status].badge
                    }`}
                  >
                    {STATUS_COLORS[selectedNode.status].label}
                  </span>
                </div>
                {selectedNode.comment && (
                  <p className="text-xs text-slate-500 pt-1">{selectedNode.comment}</p>
                )}
              </div>

              {selectedNode.enteredAt && (
                <div className="text-xs text-slate-600 space-y-0.5 pt-2 border-t border-slate-100">
                  <p>
                    <strong>Mulai:</strong> {formatDateTimeID(selectedNode.enteredAt)}
                  </p>
                  {selectedNode.exitedAt && (
                    <p>
                      <strong>Selesai:</strong> {formatDateTimeID(selectedNode.exitedAt)}
                    </p>
                  )}
                </div>
              )}

              {selectedNode.input !== undefined && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-1">Input JSON</p>
                  <pre className="text-[11px] bg-slate-900 text-emerald-200 p-2.5 rounded-lg overflow-x-auto max-h-40">
                    {JSON.stringify(selectedNode.input, null, 2)}
                  </pre>
                </div>
              )}

              {selectedNode.output !== undefined && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-1">Output JSON</p>
                  <pre className="text-[11px] bg-slate-900 text-amber-200 p-2.5 rounded-lg overflow-x-auto max-h-40">
                    {JSON.stringify(selectedNode.output, null, 2)}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
