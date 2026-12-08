import React, { useState } from 'react';
import { Publication } from '../../types/portfolio';
import { playRetroClick } from '../../utils/audio';

export function apaCitation(p: Publication): string {
  return `Rafi, M. A. A. (${p.year}). ${p.title}. ${p.journal}, ${p.volume}(${p.issue}), ${p.pages}. https://doi.org/${p.doi}`;
}

export function bibtexCitation(p: Publication): string {
  return `@article{rafi${p.year}awareness,
  author  = {Rafi, Md Al Amin},
  title   = {${p.title}},
  journal = {${p.journal}},
  volume  = {${p.volume}},
  number  = {${p.issue}},
  pages   = {${p.pages.replace('–', '--')}},
  year    = {${p.year}},
  issn    = {2158-7205},
  doi     = {${p.doi}},
  url     = {https://doi.org/${p.doi}}
}`;
}

interface PublicationsViewProps {
  publications: Publication[];
  soundEnabled: boolean;
}

export const PublicationsView: React.FC<PublicationsViewProps> = ({ publications, soundEnabled }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const [showBib, setShowBib] = useState<string | null>(null);

  const copy = (text: string, key: string) => {
    playRetroClick(soundEnabled);
    try {
      navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-black pb-2 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold font-serif text-[#000080]">PUBLICATIONS</h2>
          <p className="text-xs text-gray-600 font-mono">
            Peer-reviewed journal articles in applied artificial intelligence and healthcare.
          </p>
        </div>
        <span className="text-xs font-mono text-gray-500">
          {publications.length} Journal Article{publications.length === 1 ? '' : 's'}
        </span>
      </div>

      {publications.map((p) => (
        <div key={p.id} className="border-2 border-gray-400 bg-[#fbfbfb] shadow-sm">
          {/* Title bar */}
          <div className="bg-gradient-to-r from-[#000080] to-[#1084d0] text-white px-2 py-1 flex items-center justify-between text-xs font-bold">
            <span>📰 {p.journalShort}-{p.doi.split('.').pop()} · {p.journalShort} Vol. {p.volume}, Issue {p.issue} ({p.year})</span>
            <span className="bg-[#ffff99] text-black px-1.5 border border-[#cccc00] font-mono text-[10px]">★ NEW · PUBLISHED</span>
          </div>

          <div className="p-4 space-y-3">
            <div>
              <h3 className="text-base font-bold text-[#000080] font-serif leading-snug">{p.title}</h3>
              <p className="text-xs text-gray-800 mt-1">
                <span className="font-bold underline">{p.authors}</span> ·{' '}
                <span className="italic">{p.journal}</span>, {p.volume}({p.issue}), {p.pages}
              </p>
              <p className="text-[11px] font-mono text-gray-600 mt-0.5">
                {p.type} · ISSN {p.issn} · {p.publisher}
              </p>
            </div>

            {/* Meta grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[10px] font-mono">
              <div className="bg-white border border-gray-300 p-1.5"><span className="block text-gray-500">RECEIVED</span><b>{p.received}</b></div>
              <div className="bg-white border border-gray-300 p-1.5"><span className="block text-gray-500">ACCEPTED</span><b>{p.accepted}</b></div>
              <div className="bg-white border border-gray-300 p-1.5"><span className="block text-gray-500">PUBLISHED</span><b>{p.published}</b></div>
              <div className="bg-white border border-gray-300 p-1.5 break-all"><span className="block text-gray-500">DOI</span>
                <a href={p.articleUrl} target="_blank" rel="noreferrer" className="text-[#0000ee] underline font-bold">{p.doi}</a>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2">
              <a href={p.articleUrl} target="_blank" rel="noreferrer" onClick={() => playRetroClick(soundEnabled)}
                className="px-3 py-1.5 bevel-button font-bold text-xs text-[#000080]">🌐 Read on Journal (DOI)</a>
              {p.pdfUrl && (
                <a href={p.pdfUrl} target="_blank" rel="noreferrer" onClick={() => playRetroClick(soundEnabled)}
                  className="px-3 py-1.5 bevel-button font-bold text-xs text-red-700">📄 Full-Text PDF</a>
              )}
              {p.certificateUrl && (
                <a href={p.certificateUrl} target="_blank" rel="noreferrer" onClick={() => playRetroClick(soundEnabled)}
                  className="px-3 py-1.5 bevel-button font-bold text-xs text-[#006600]">🏅 Publication Certificate</a>
              )}
              <button onClick={() => copy(apaCitation(p), p.id + '-apa')} className="px-3 py-1.5 bevel-button font-bold text-xs">
                {copied === p.id + '-apa' ? '✓ Copied!' : '📋 Copy APA Citation'}
              </button>
              <button onClick={() => { playRetroClick(soundEnabled); setShowBib(showBib === p.id ? null : p.id); }}
                className="px-3 py-1.5 bevel-button font-bold text-xs">
                {showBib === p.id ? '✕ Hide BibTeX' : '{ } BibTeX'}
              </button>
            </div>

            {showBib === p.id && (
              <div className="relative">
                <pre className="bg-black text-[#00ff00] text-[10px] p-2 overflow-x-auto border-2 border-gray-500 font-mono">{bibtexCitation(p)}</pre>
                <button onClick={() => copy(bibtexCitation(p), p.id + '-bib')}
                  className="absolute top-1 right-1 px-2 py-0.5 bevel-button text-[10px] font-bold">
                  {copied === p.id + '-bib' ? '✓ Copied' : 'Copy'}
                </button>
              </div>
            )}

            {/* Abstract */}
            <div className="bg-white p-2.5 border border-gray-300">
              <span className="font-mono font-bold text-[11px] text-[#000080] block mb-1">Abstract (summary):</span>
              <p className="text-xs text-gray-800 leading-relaxed">{p.abstract}</p>
            </div>

            {/* Findings */}
            <div className="bg-white p-2.5 border border-gray-300">
              <span className="font-mono font-bold text-[11px] text-[#000080] block mb-1">Key Findings:</span>
              <ul className="list-disc pl-5 space-y-1 text-xs text-gray-800">
                {p.keyFindings.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>

            <div className="flex flex-wrap gap-1 items-center">
              <span className="font-mono text-[10px] font-bold text-gray-600 mr-1">METHODS:</span>
              {p.methods.map((m) => (
                <span key={m} className="font-mono text-[10px] bg-[#e8e8e8] border border-gray-400 px-1 font-bold">{m}</span>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 items-center">
              <span className="font-mono text-[10px] font-bold text-gray-600 mr-1">KEYWORDS:</span>
              {p.keywords.map((k) => (
                <span key={k} className="font-mono text-[10px] bg-[#ffffcc] border border-[#cccc00] px-1">{k}</span>
              ))}
            </div>

            <div className="text-[10px] font-mono text-gray-600 border-t border-gray-300 pt-2">
              <b>Cite as:</b> {apaCitation(p)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
