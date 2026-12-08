import React from "react";
import { ArrowRight, Layers } from "lucide-react";

interface ModuleRoadmapCardProps {
  title: string;
  description: string;
  phaseLabel: string;
  plannedCapabilities: string[];
}

export function ModuleRoadmapCard({
  title,
  description,
  phaseLabel,
  plannedCapabilities,
}: ModuleRoadmapCardProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
              <Layers className="h-3.5 w-3.5" />
              {phaseLabel}
            </span>
            <h2 className="mt-3 text-xl font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">{description}</p>
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Planned Module Scope
          </h3>
          <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {plannedCapabilities.map((capability) => (
              <li
                key={capability}
                className="flex items-center gap-2 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-2"
              >
                <ArrowRight className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span>{capability}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
