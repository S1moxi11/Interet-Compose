import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { getItem } from '../core/character';
import { MAX_FIRST_NAME_LENGTH, normalizeFirstName } from '../core/engine';
import { GAME_DATA } from '../core/gameData';
import type { Appearance, LifeGoal, NewPlayer, StartingProfile } from '../types';
import { CharacterPreview, drawAppearance, TraitEditor } from './character/CharacterEditor';
import { Portrait } from './character/Portrait';
import { Button } from './components/Button';
import { SaveImport } from './components/SaveImport';
import { formatEuros, formatGameDate } from './format';

const STEPS = [
  {
    title: 'Qui es-tu\u00a0?',
    hint: 'Un prénom, un visage. Tes traits ne changeront plus\u00a0; tes vêtements, si.',
  },
  {
    title: 'D’où pars-tu\u00a0?',
    hint: 'Ton point de départ change tes revenus, tes dépenses et tes premières années.',
  },
  {
    title: 'Qu’est-ce qui te fait avancer\u00a0?',
    hint: 'Ton objectif te donne un cap. Tu restes libre de tous tes choix.',
  },
];
const LAST_STEP = STEPS.length - 1;

/** Tenue et âge du portrait, tant que le point de départ n'est pas choisi. */
const DRAFT = { outfitId: 'white-tee', age: 23 };

interface OnboardingProps {
  onStart: (player: NewPlayer) => void;
  /** Partie en cours, que la nouvelle remplacera. */
  current?: { month: number; onKeep: () => void };
}

/** Création du personnage, en trois écrans. */
export function Onboarding({ onStart, current }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState('');
  const [appearance, setAppearance] = useState(drawAppearance);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [goalId, setGoalId] = useState<string | null>(null);

  const isStepComplete = [normalizeFirstName(firstName) !== '', profileId !== null, goalId !== null];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isStepComplete[step]) {
      return;
    }
    if (step < LAST_STEP) {
      setStep(step + 1);
    } else if (profileId && goalId) {
      onStart({ firstName, appearance, profileId, goalId });
    }
  };

  return (
    <form onSubmit={submit} className="mx-auto min-h-dvh max-w-5xl px-5 pt-[env(safe-area-inset-top)] lg:px-8">
      <div className="flex h-16 items-center justify-between gap-4">
        <Steps current={step} />
        <div className="-mr-3">
          {step > 0 ? (
            <TextButton onClick={() => setStep(step - 1)}>Retour</TextButton>
          ) : (
            current && <TextButton onClick={current.onKeep}>Revenir à ma partie</TextButton>
          )}
        </div>
      </div>

      {/* La clé rejoue l'animation à chaque écran. */}
      <div key={step} className="animate-rise pt-6 pb-40 sm:pt-14">
        {step === 0 ? (
          <Identity
            firstName={firstName}
            appearance={appearance}
            canImport={!current}
            onNameChange={setFirstName}
            onAppearanceChange={setAppearance}
          />
        ) : (
          <StepTitle {...STEPS[step]} />
        )}
        {step === 1 && (
          <CardGroup label={STEPS[1].title} className="lg:grid-cols-3 lg:gap-y-0">
            {GAME_DATA.profiles.map((profile) => (
              <ChoiceCard
                key={profile.id}
                name="profile"
                isChecked={profile.id === profileId}
                onCheck={() => setProfileId(profile.id)}
                className="lg:row-span-4 lg:grid lg:grid-rows-subgrid"
              >
                <ProfileContent profile={profile} appearance={appearance} />
              </ChoiceCard>
            ))}
          </CardGroup>
        )}
        {step === 2 && (
          <CardGroup label={STEPS[2].title} className="lg:grid-cols-2">
            {GAME_DATA.goals.map((goal) => (
              <ChoiceCard
                key={goal.id}
                name="goal"
                isChecked={goal.id === goalId}
                onCheck={() => setGoalId(goal.id)}
              >
                <GoalContent goal={goal} />
              </ChoiceCard>
            ))}
          </CardGroup>
        )}
      </div>

      {/* Le dégradé laisse passer les appuis vers les cartes qu'il recouvre. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-linear-to-t from-canvas from-70% px-5 pt-10 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto mx-auto max-w-md text-center">
          {current && step === LAST_STEP && (
            <p className="mb-3 text-sm text-ink-soft">
              Ta partie en cours ({formatGameDate(current.month)}) sera remplacée.
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            className="min-h-14 w-full text-base"
            disabled={!isStepComplete[step]}
          >
            {step < LAST_STEP ? 'Continuer' : 'Commencer'}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Steps({ current }: { current: number }) {
  return (
    <div
      role="img"
      aria-label={`Étape ${current + 1} sur ${STEPS.length}`}
      className="flex gap-1.5"
    >
      {STEPS.map(({ title }, index) => (
        <span
          key={title}
          className={`h-1 w-8 rounded-full transition-colors duration-500 ${index <= current ? 'bg-ink' : 'bg-line'}`}
        />
      ))}
    </div>
  );
}

function StepTitle({ title, hint }: { title: string; hint: string }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // Chaque écran repart d'en haut, et son titre est lu par les lecteurs d'écran.
    window.scrollTo({ top: 0 });
    titleRef.current?.focus();
  }, []);
  return (
    <>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="text-4xl font-semibold tracking-[-0.03em] text-balance outline-none sm:text-5xl"
      >
        {title}
      </h1>
      <p className="mt-3 max-w-md text-pretty text-ink-soft">{hint}</p>
    </>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 rounded-full px-3 text-sm text-ink-soft transition-colors hover:text-ink"
    >
      {children}
    </button>
  );
}

interface IdentityProps {
  firstName: string;
  appearance: Appearance;
  canImport: boolean;
  onNameChange: (firstName: string) => void;
  onAppearanceChange: (appearance: Appearance) => void;
}

/** Le prénom, puis les traits. Sur un grand écran, le portrait se tient à côté des réglages. */
function Identity({
  firstName,
  appearance,
  canImport,
  onNameChange,
  onAppearanceChange,
}: IdentityProps) {
  const editor = { appearance, onChange: onAppearanceChange, ...DRAFT };
  return (
    <div className="grid max-w-md grid-cols-1 gap-y-8 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_1fr] lg:gap-x-16">
      <div>
        <StepTitle {...STEPS[0]} />
        <input
          type="text"
          aria-label="Prénom"
          placeholder="Ton prénom"
          autoComplete="given-name"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="next"
          maxLength={MAX_FIRST_NAME_LENGTH}
          value={firstName}
          onChange={(event) => onNameChange(event.target.value)}
          className="mt-8 w-full border-b border-line bg-transparent py-3 text-2xl font-medium transition-colors outline-none placeholder:text-ink-soft/50 focus:border-ink"
        />
      </div>
      <div className="-mb-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mb-0">
        <CharacterPreview {...editor} className="lg:h-128" />
      </div>
      <div className="lg:col-start-1">
        <TraitEditor {...editor} />
        {canImport && (
          <div className="mt-12 border-t border-line pt-6">
            <p className="mb-4 text-sm text-pretty text-ink-soft">
              Tu as déjà commencé ailleurs&nbsp;? Reprends ta partie avec son fichier d’export.
            </p>
            <SaveImport current={null} />
          </div>
        )}
      </div>
    </div>
  );
}

interface CardGroupProps {
  label: string;
  className: string;
  children: ReactNode;
}

function CardGroup({ label, className, children }: CardGroupProps) {
  return (
    <div role="radiogroup" aria-label={label} className={`mt-8 grid gap-3 sm:mt-10 ${className}`}>
      {children}
    </div>
  );
}

interface ChoiceCardProps {
  name: string;
  isChecked: boolean;
  onCheck: () => void;
  /** Une sous-grille garde alignés les contenus de cartes voisines. */
  className?: string;
  children: ReactNode;
}

function ChoiceCard({ name, isChecked, onCheck, className = '', children }: ChoiceCardProps) {
  return (
    <label
      className={`flex cursor-pointer flex-col rounded-3xl border border-line bg-card p-5 transition duration-200 ease-soft hover:border-ink-soft/60 has-checked:border-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink sm:p-6 ${className}`}
    >
      <input type="radio" name={name} checked={isChecked} onChange={onCheck} className="sr-only" />
      {children}
    </label>
  );
}

interface ProfileContentProps {
  profile: StartingProfile;
  appearance: Appearance;
}

function ProfileContent({ profile, appearance }: ProfileContentProps) {
  const facts = [
    { label: 'Capital', amount: profile.cash },
    { label: 'Revenus', amount: profile.monthlyIncome },
    { label: 'Dépenses', amount: profile.monthlyExpenses },
  ];
  return (
    <>
      <span className="flex items-center gap-4">
        <Portrait
          look={{ appearance, items: [getItem(profile.outfitId)], age: profile.age }}
          className="size-16 rounded-2xl"
        />
        <span>
          <span className="block text-lg leading-snug font-medium text-balance">{profile.name}</span>
          <span className="text-sm text-ink-soft">{profile.age} ans</span>
        </span>
      </span>
      <span className="mt-4 text-sm text-pretty text-ink-soft">{profile.description}</span>
      <span className="my-5 grid grid-cols-3 gap-3 border-y border-line py-4">
        {facts.map(({ label, amount }) => (
          <span key={label}>
            <span className="block text-xs text-ink-soft">{label}</span>
            <span className="mt-0.5 block font-medium tabular-nums">{formatEuros(amount)}</span>
          </span>
        ))}
      </span>
      <span className="grid grid-cols-[auto_1fr] content-start gap-x-2.5 gap-y-2 text-sm text-pretty">
        <span className="font-semibold text-gain">+</span>
        <span>{profile.bonus}</span>
        <span className="font-semibold text-loss">−</span>
        <span>{profile.malus}</span>
      </span>
    </>
  );
}

function GoalContent({ goal }: { goal: LifeGoal }) {
  return (
    <>
      <span className="text-lg font-medium">{goal.name}</span>
      <span className="mt-1.5 text-sm text-pretty text-ink-soft">{goal.description}</span>
    </>
  );
}
