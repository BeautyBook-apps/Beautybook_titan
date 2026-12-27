import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowUpRight, BookOpen, CircleDot, Heart, Sparkles } from "lucide-react";
import BeautyImage from "@/components/ui/BeautyImage";

const pickText = (...values) => values.find((value) => typeof value === "string" && value.trim())?.trim() || "";

const toImageUrl = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value;
  return value.url || value.image_url || value.src || "";
};

const collectImages = (inspiration) => {
  const values = [
    inspiration?.cover,
    inspiration?.image_url,
    inspiration?.thumbnail_url,
    ...(Array.isArray(inspiration?.images) ? inspiration.images : []),
    ...(Array.isArray(inspiration?.gallery) ? inspiration.gallery : []),
    ...(Array.isArray(inspiration?.story_images) ? inspiration.story_images : []),
  ];
  return [...new Set(values.map(toImageUrl).filter(Boolean))];
};

const paragraphs = (text, fallback) => {
  const value = pickText(text, fallback);
  return value.split(/\n+/).map((part) => part.trim()).filter(Boolean);
};

function StoryImage({ src, alt, className = "" }) {
  if (!src) {
    return <div className={`flex items-center justify-center bg-gradient-to-br from-orange-200 via-rose-100 to-[#f7efe5] ${className}`}><Sparkles className="h-8 w-8 text-orange-500/60" /></div>;
  }
  return <BeautyImage src={src} alt={alt} loading="lazy" decoding="async" className={`object-cover ${className}`} />;
}

function MagazineChapter({ number, eyebrow, title, copy, image, reversed = false }) {
  return (
    <article className="relative grid gap-6 border-t border-slate-900/10 py-10 md:grid-cols-[0.8fr_1.2fr] md:gap-12">
      <div className={reversed ? "md:order-2" : ""}>
        <div className="flex items-center gap-3 text-orange-600">
          <span className="font-serif text-4xl italic leading-none">{number}</span>
          <span className="h-px w-10 bg-orange-400" />
          <span className="text-[10px] font-black uppercase tracking-[0.22em]">{eyebrow}</span>
        </div>
        <h2 className="mt-4 max-w-md font-serif text-[34px] leading-[0.98] tracking-[-0.04em] text-slate-950 sm:text-[42px]">{title}</h2>
        <div className="mt-5 space-y-3 text-[15px] leading-7 text-slate-600">
          {paragraphs(copy, "Une histoire de gestes, de matière et de personnalité.").map((paragraph, index) => <p key={index}>{paragraph}</p>)}
        </div>
      </div>
      <figure className={`overflow-hidden rounded-[1.4rem] bg-slate-200 shadow-[0_22px_50px_-30px_rgba(15,23,42,0.65)] ${reversed ? "md:order-1" : ""}`}>
        <StoryImage src={image} alt={title} className="h-[320px] w-full sm:h-[390px]" />
        <figcaption className="flex items-center justify-between bg-white px-4 py-3 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
          <span>Beauté en mouvement</span>
          <span>BeautyBook / {number}</span>
        </figcaption>
      </figure>
    </article>
  );
}

function InspirationStoryContent({ inspiration, onClose }) {
  const images = collectImages(inspiration);
  const title = pickText(inspiration?.title, "Une inspiration BeautyBook");
  const category = pickText(inspiration?.category, inspiration?.subcategory, "Beauté contemporaine");
  const story = pickText(inspiration?.story, inspiration?.histoire, inspiration?.history, inspiration?.description);
  const origin = pickText(inspiration?.origin, inspiration?.origine, inspiration?.origins);
  const meaning = pickText(inspiration?.inspiration, inspiration?.meaning, inspiration?.signification);
  const author = pickText(inspiration?.author_name, inspiration?.author, "La rédaction BeautyBook");
  const hero = images[0];
  const detail = images[1] || hero;
  const texture = images[2] || detail;
  const storyFallback = "Une silhouette pensée comme un langage : elle commence par une envie, se précise dans le geste, puis devient une manière de se sentir soi-même.";
  const originFallback = "Les inspirations beauté se transmettent, se transforment et reviennent toujours avec un nouveau regard. Ici, les lignes familières rencontrent une énergie plus actuelle.";
  const meaningFallback = "Ce qui reste, c’est l’équilibre : une texture vivante, un mouvement reconnaissable et cette liberté de l’adapter à chaque personnalité.";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="fixed inset-0 overflow-y-auto bg-[#f7f2eb] text-slate-950"
      style={{ zIndex: 2147483647 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Histoire de ${title}`}
    >
      <header className="sticky top-0 z-30 border-b border-slate-900/10 bg-[#f7f2eb]/90 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top,12px))] backdrop-blur-xl sm:px-7">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <button onClick={onClose} aria-label="Fermer l’histoire" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-slate-800 shadow-sm ring-1 ring-slate-900/10 transition-transform active:scale-90">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="text-[9px] font-black uppercase tracking-[0.28em] text-orange-600">BeautyBook / journal</p>
            <p className="mt-0.5 text-[11px] font-black uppercase tracking-[0.18em] text-slate-500">Récit d’une inspiration</p>
          </div>
          <button onClick={onClose} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-900/10 bg-white text-slate-400 transition-transform active:scale-90">
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl pb-16 sm:px-6 lg:px-10">
        <section className="relative min-h-[72dvh] overflow-hidden bg-slate-950 sm:min-h-[680px] sm:rounded-b-[2rem]">
          <StoryImage src={hero} alt={title} className="absolute inset-0 h-full w-full opacity-90" />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-transparent to-slate-950/90" />
          <div className="absolute left-5 top-6 right-5 flex items-start justify-between text-white sm:left-8 sm:right-8">
            <p className="text-[10px] font-black uppercase tracking-[0.24em]">BB / 001 — {category}</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/60">Édition digitale</p>
          </div>
          <div className="absolute bottom-8 left-5 right-5 sm:bottom-12 sm:left-8 sm:right-8">
            <div className="mb-5 flex items-center gap-3 text-orange-300">
              <span className="h-px w-12 bg-orange-300" />
              <span className="text-[10px] font-black uppercase tracking-[0.24em]">Signature de l’inspiration</span>
            </div>
            <h1 className="max-w-3xl font-serif text-[clamp(3.2rem,13vw,7.8rem)] leading-[0.82] tracking-[-0.065em] text-white">{title}</h1>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] font-black uppercase tracking-[0.18em] text-white/70">
              <span>Par {author}</span><span className="h-1 w-1 rounded-full bg-orange-300" /><span>Lecture 04 min</span>
            </div>
          </div>
        </section>

        <section className="grid gap-8 px-5 py-12 sm:px-2 sm:py-16 md:grid-cols-[0.32fr_0.68fr] md:gap-14">
          <aside className="border-t-2 border-slate-950 pt-4">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-orange-600">À retenir</p>
            <div className="mt-6 grid grid-cols-2 gap-4 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 md:grid-cols-1">
              <div><p className="font-serif text-3xl font-normal normal-case tracking-tight text-slate-950">01</p><p className="mt-1">Une intention</p></div>
              <div><p className="font-serif text-3xl font-normal normal-case tracking-tight text-slate-950">02</p><p className="mt-1">Un geste</p></div>
              <div><p className="font-serif text-3xl font-normal normal-case tracking-tight text-slate-950">03</p><p className="mt-1">Une signature</p></div>
            </div>
          </aside>
          <article>
            <p className="font-serif text-[29px] leading-[1.16] tracking-[-0.035em] text-slate-950 sm:text-[38px]">Une inspiration n’est jamais seulement un look. C’est une histoire que l’on porte, un détail que l’on reconnaît et une façon de laisser entrer un peu plus de soi.</p>
            <p className="mt-6 max-w-2xl text-[15px] leading-7 text-slate-600">{paragraphs(story, storyFallback).slice(0, 2).join(" ")}</p>
          </article>
        </section>

        <section className="px-5 sm:px-2">
          <figure className="relative overflow-hidden bg-slate-900 sm:rounded-[1.8rem]">
            <StoryImage src={detail} alt={`${title} — détail`} className="h-[360px] w-full opacity-85 sm:h-[520px]" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
            <figcaption className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white sm:bottom-7 sm:left-7 sm:right-7">
              <p className="max-w-xs font-serif text-2xl leading-tight">Le détail fait la différence.</p>
              <span className="text-right text-[9px] font-black uppercase tracking-[0.2em] text-white/60">Vue / matière<br />02 — 04</span>
            </figcaption>
          </figure>
        </section>

        <section className="px-5 py-12 sm:px-2 sm:py-16">
          <MagazineChapter number="01" eyebrow="L’impulsion" title="Tout commence par une envie." copy={story || storyFallback} image={hero} />
          <MagazineChapter number="02" eyebrow="Les origines" title="Des gestes qui traversent le temps." copy={origin || originFallback} image={detail} reversed />
          <MagazineChapter number="03" eyebrow="La signature" title="Quand la matière devient attitude." copy={meaning || meaningFallback} image={texture} />
        </section>

        <section className="mx-5 overflow-hidden bg-slate-950 px-6 py-10 text-white sm:mx-2 sm:rounded-[1.8rem] sm:px-10 sm:py-14">
          <div className="flex items-start gap-4">
            <CircleDot className="mt-1 h-5 w-5 shrink-0 text-orange-300" />
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.23em] text-orange-300">La phrase à garder</p>
              <blockquote className="mt-4 max-w-3xl font-serif text-[34px] leading-[0.98] tracking-[-0.04em] sm:text-[48px]">« La beauté commence là où le geste devient personnel. »</blockquote>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">BeautyBook / note éditoriale</p>
            </div>
          </div>
        </section>

        <section className="grid gap-8 px-5 py-12 sm:px-2 sm:py-16 md:grid-cols-[1.1fr_0.9fr] md:items-center">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-orange-600">Aujourd’hui</p>
            <h2 className="mt-3 max-w-lg font-serif text-[42px] leading-[0.94] tracking-[-0.05em] text-slate-950">Une histoire à continuer.</h2>
            <p className="mt-5 max-w-lg text-[15px] leading-7 text-slate-600">Cette inspiration évolue avec celles et ceux qui la portent. Enregistrez-la, partagez-la ou trouvez la personne qui saura lui donner votre propre accent.</p>
            <button type="button" onClick={onClose} className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[#E8732A] to-[#E84466] px-5 text-[11px] font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-orange-500/25 transition-all hover:brightness-105 active:scale-95">
              <Heart className="h-4 w-4" /> Retour à l’inspiration
            </button>
          </div>
          <figure className="relative rotate-2 overflow-hidden rounded-[1.4rem] bg-white p-2 shadow-[0_22px_50px_-28px_rgba(15,23,42,0.55)]">
            <StoryImage src={texture} alt={`${title} — signature`} className="h-[300px] w-full rounded-[1rem] sm:h-[370px]" />
            <figcaption className="flex items-center justify-between px-3 py-3 text-[9px] font-black uppercase tracking-[0.16em] text-slate-400"><span>{category}</span><span>BeautyBook</span></figcaption>
          </figure>
        </section>

        <footer className="border-t border-slate-900/10 px-5 py-8 text-center sm:px-2">
          <BookOpen className="mx-auto h-5 w-5 text-orange-500" />
          <p className="mt-3 text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">Fin du récit — merci d’avoir lu</p>
        </footer>
      </main>
    </motion.div>
  );
}

export default function InspirationStoryPage({ inspiration, onClose }) {
  const content = (
    <AnimatePresence mode="wait" initial>
      <InspirationStoryContent inspiration={inspiration} onClose={onClose} />
    </AnimatePresence>
  );
  return typeof document === "undefined" ? content : createPortal(content, document.body);
}
