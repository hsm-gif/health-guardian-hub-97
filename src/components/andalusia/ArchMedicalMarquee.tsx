import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const IMAGES: { src: string; alt: string }[] = [
  { src: "https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=400&q=70", alt: "Stéthoscope" },
  { src: "https://images.unsplash.com/photo-1581595219315-a187dd40c322?auto=format&fit=crop&w=400&q=70", alt: "Microscope de laboratoire" },
  { src: "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=400&q=70", alt: "Comprimés" },
  { src: "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=400&q=70", alt: "Médecin souriant" },
  { src: "https://images.unsplash.com/photo-1530026405186-ed1f139313f8?auto=format&fit=crop&w=400&q=70", alt: "Scanner médical" },
  { src: "https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=400&q=70", alt: "Laboratoire" },
  { src: "https://images.unsplash.com/photo-1631815588090-d4bfec5b1ccb?auto=format&fit=crop&w=400&q=70", alt: "Dossier patient" },
  { src: "https://images.unsplash.com/photo-1559757175-5700dde675bc?auto=format&fit=crop&w=400&q=70", alt: "Tracé ECG" },
];

function Column({
  items,
  direction,
  duration,
  reduceMotion,
}: {
  items: typeof IMAGES;
  direction: "up" | "down";
  duration: number;
  reduceMotion: boolean;
}) {
  const loop = [...items, ...items];
  const from = direction === "up" ? "0%" : "-50%";
  const to = direction === "up" ? "-50%" : "0%";

  return (
    <div className="relative overflow-hidden">
      <motion.div
        className="flex flex-col gap-3"
        initial={{ y: from }}
        animate={reduceMotion ? undefined : { y: [from, to] }}
        transition={{
          duration,
          ease: "linear",
          repeat: Infinity,
        }}
      >
        {loop.map((img, i) => (
          <div
            key={`${img.src}-${i}`}
            className="overflow-hidden rounded-xl ring-1 ring-[color:var(--brass)]/30 shadow-md"
          >
            <img
              src={img.src}
              alt={img.alt}
              loading="lazy"
              className="aspect-square h-auto w-full object-cover"
            />
          </div>
        ))}
      </motion.div>
    </div>
  );
}

export function ArchMedicalMarquee({ className }: { className?: string }) {
  const reduceMotion = useReducedMotion() ?? false;
  const colA = IMAGES;
  const colB = [...IMAGES.slice(4), ...IMAGES.slice(0, 4)];

  return (
    <div className={cn("grid grid-cols-2 gap-3 p-3", className)} aria-hidden="true">
      <Column items={colA} direction="up" duration={28} reduceMotion={reduceMotion} />
      <Column items={colB} direction="down" duration={34} reduceMotion={reduceMotion} />
    </div>
  );
}
