import React, { useEffect, useRef } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend,
);

export interface EngineeringSeries {
  label: string;
  data: number[];
  color: string;
  fill?: boolean;
  dashed?: boolean;
}

interface EngineeringChartProps {
  title: string;
  unitLabel: string;
  xValues: number[];
  xUnit: string;
  series: EngineeringSeries[];
  height?: number;
}

export const EngineeringChart: React.FC<EngineeringChartProps> = ({
  title,
  unitLabel,
  xValues,
  xUnit,
  series,
  height = 132,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart<'line'> | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const labels = xValues.map((v) => v.toFixed(1));
    const datasets = series.map((s) => ({
      label: s.label,
      data: s.data,
      borderColor: s.color,
      backgroundColor: s.fill ? `${s.color}22` : 'transparent',
      borderWidth: 1.75,
      borderDash: s.dashed ? [5, 4] : undefined,
      pointRadius: 0,
      pointHoverRadius: 3,
      fill: Boolean(s.fill),
      tension: 0.12,
    }));

    if (chartRef.current) {
      chartRef.current.data.labels = labels;
      chartRef.current.data.datasets = datasets;
      const yScale = chartRef.current.options.scales?.y as { title?: { text?: string } } | undefined;
      const xScale = chartRef.current.options.scales?.x as { title?: { text?: string } } | undefined;
      if (yScale?.title) yScale.title.text = unitLabel;
      if (xScale?.title) xScale.title.text = xUnit;
      chartRef.current.update('none');
      return;
    }

    chartRef.current = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: series.length > 1,
            position: 'top',
            align: 'end',
            labels: {
              color: '#94A3B8',
              boxWidth: 10,
              boxHeight: 2,
              font: { family: 'JetBrains Mono', size: 9 },
              padding: 6,
            },
          },
          tooltip: {
            backgroundColor: '#0F172A',
            borderColor: '#334155',
            borderWidth: 1,
            titleColor: '#E2E8F0',
            bodyColor: '#CBD5E1',
            titleFont: { family: 'JetBrains Mono', size: 10 },
            bodyFont: { family: 'JetBrains Mono', size: 10 },
            padding: 6,
          },
        },
        scales: {
          x: {
            grid: { color: '#1E293B' },
            ticks: {
              color: '#64748B',
              maxTicksLimit: 6,
              font: { family: 'JetBrains Mono', size: 9 },
            },
            title: {
              display: true,
              text: xUnit,
              color: '#64748B',
              font: { family: 'JetBrains Mono', size: 9 },
              padding: 0,
            },
          },
          y: {
            grid: { color: '#1E293B' },
            ticks: {
              color: '#94A3B8',
              maxTicksLimit: 4,
              font: { family: 'JetBrains Mono', size: 9 },
              callback: (val) => {
                const n = Number(val);
                if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`;
                return Number.isInteger(n) ? `${n}` : n.toFixed(1);
              },
            },
            title: {
              display: true,
              text: unitLabel,
              color: '#64748B',
              font: { family: 'JetBrains Mono', size: 9 },
              padding: 0,
            },
          },
        },
      },
    });
  }, [xValues, series, unitLabel, xUnit]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, []);

  return (
    <div className="bg-[#0B0F14] border border-[#1C2633] rounded-md p-2.5">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[11px] font-medium text-slate-200 tracking-wide">{title}</span>
        <span className="font-mono-num text-[10px] text-slate-400">{unitLabel}</span>
      </div>
      <div style={{ height }} className="w-full relative">
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
};
