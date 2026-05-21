## Objectif
Animer l'intérieur de l'arc mauresque bleu du hero (landing) avec un défilé continu d'images médicales, tout en gardant lisibles le logo MediLink et la citation kufique.

## Approche visuelle
- **Marquee vertical** infini (Framer Motion, `animate` + `repeat: Infinity`, ~25s par cycle) à l'intérieur de l'arc.
- **2 colonnes** d'images qui défilent en sens opposés (haut→bas et bas→haut) pour un effet "atelier andalou" riche.
- **Couches**, de l'arrière vers l'avant :
  1. Dégradé lapis/émeraude existant (inchangé)
  2. Grille 2 colonnes d'images médicales (cards arrondies, ~aspect carré, gap 12px)
  3. Motif `ZelligePattern` actuel (opacity 0.18)
  4. **Voile sombre** `bg-gradient-to-b from-[lapis-ink]/70 via-[lapis-ink]/40 to-[lapis-ink]/80` + léger `backdrop-blur-[2px]` pour garantir le contraste de la citation
  5. Logo + citation kufique (inchangés, centrés)
- Anneau laiton conservé. `overflow-hidden` déjà fourni par `MoorishArch`.

## Images
8 photos médicales libres de droits (Unsplash, URLs directes `images.unsplash.com/?w=400&q=70`) :
stéthoscope, microscope, comprimés, médecin souriant, scanner, laboratoire, dossier patient, pouls/ECG. Chargées via `<img loading="lazy" />`, ratio ~1/1, `rounded-xl` + fine bordure laiton 20%.

Pas d'asset local — URLs distantes pour éviter d'alourdir le bundle. Liste dupliquée dans la track pour la boucle sans saut.

## Composant
Nouveau fichier **`src/components/andalusia/ArchMedicalMarquee.tsx`** :
- Props : `className?`
- Définit `IMAGES` (array de 8 URLs + alt FR génériques)
- Rend 2 colonnes `motion.div` translatées en Y, chacune contient `[...IMAGES, ...IMAGES]`
- `prefers-reduced-motion` : on désactive l'animation (transition statique) si l'utilisateur l'a demandé.

## Édit dans `src/routes/index.tsx`
À l'intérieur du `<MoorishArch>` existant (lignes 284-299), insérer le marquee **entre** le gradient et le `ZelligePattern`, puis ajouter le voile dégradé juste avant le bloc texte. Aucun autre changement sur la page.

```text
<MoorishArch …>
  <ArchMedicalMarquee className="absolute inset-0" />   ← nouveau
  <ZelligePattern … />                                  ← existant
  <div className="absolute inset-0 bg-gradient-to-b
       from-[color:var(--lapis-ink)]/75 via-[color:var(--lapis-ink)]/45
       to-[color:var(--lapis-ink)]/85" />               ← nouveau voile
  <div className="relative … text-center text-white">   ← existant
    <PlatformLogo … />
    <p>{t("landing_hero_quote")}</p>
    …
  </div>
</MoorishArch>
```

## Hors scope
- Pas de changement d'i18n, de routes, de logo, de schéma, ni des autres sections.
- Pas d'upload d'images locales (URLs Unsplash suffisent ; remplaçables plus tard).

## Fichiers
- **Créé** : `src/components/andalusia/ArchMedicalMarquee.tsx`
- **Édité** : `src/routes/index.tsx` (uniquement le bloc `<MoorishArch>` du Hero)
