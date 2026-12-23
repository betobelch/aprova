'use client';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { bytes, MAX_ARTWORK_BYTES } from '@aprova/core';

/** Envio com progresso. XMLHttpRequest porque fetch ainda não informa o andamento do envio. */
export function EnviarArquivo({ url, enviar, children }: { url: string; enviar: string; children?: React.ReactNode }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const [progresso, setProgresso] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function escolher(file: File | undefined) {
    setErro(null);
    setNome(file ? `${file.name}, ${bytes(file.size)}` : null);
    if (file && file.size > MAX_ARTWORK_BYTES) setErro('O arquivo passa de 50 MB.');
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const file = input.current?.files?.[0];
    if (!file) return setErro('Escolha um arquivo.');
    if (file.size > MAX_ARTWORK_BYTES) return setErro('O arquivo passa de 50 MB.');
    setErro(null);
    setProgresso(0);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.upload.onprogress = (ev) => ev.lengthComputable && setProgresso(ev.loaded / ev.total);
    const falhou = (msg: string) => { setProgresso(null); setErro(msg); };
    xhr.onerror = () => falhou('A conexão caiu durante o envio. Tente de novo.');
    xhr.onload = () => {
      let r: { url?: string; error?: string } = {};
      try { r = JSON.parse(xhr.responseText); } catch { /* resposta inesperada */ }
      if (xhr.status < 300 && r.url) { router.push(r.url); router.refresh(); } else falhou(r.error ?? 'O envio falhou. Tente de novo.');
    };
    xhr.send(new FormData(e.currentTarget));
  }
  return (
    <form className="formulario" onSubmit={submit} noValidate>
      {children}
      <label className="soltar" data-sobre={sobre} onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); if (input.current && e.dataTransfer.files.length) { input.current.files = e.dataTransfer.files; escolher(e.dataTransfer.files[0]); } }}>
        <strong>{nome ?? 'Arraste o arquivo ou clique para escolher'}</strong>
        <span className="mono suave">PNG, JPG, WebP ou PDF, até 50 MB</span>
        <input ref={input} className="so-leitor" type="file" name="arquivo" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => escolher(e.target.files?.[0])} />
      </label>
      {progresso !== null && <progress value={progresso} aria-label="Andamento do envio" />}
      {erro && <p className="aviso ruim" role="alert">{erro}</p>}
      <button className="botao cheio grande" disabled={progresso !== null}>{progresso === null ? enviar : progresso < 1 ? `Enviando, ${Math.round(progresso * 100)}%` : 'Concluindo…'}</button>
    </form>
  );
}
