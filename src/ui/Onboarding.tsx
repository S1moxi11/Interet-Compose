import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MAX_FIRST_NAME_LENGTH, normalizeFirstName } from '../core/engine';
import { GAME_DATA } from '../core/gameData';
import type { LifeGoal, Player, StartingProfile } from '../types';
import { Avatar, AVATARS } from './components/Avatar';
import { Button } from './components/Button';
import { SaveImport } from './components/SaveImport';
import { formatEuros, formatGameDate } from './format';

const STEPS = [
  {
    title: 'Comment t’appelles-tu\u00a0?',
    hint: 'C’est ton histoire. Donne-lui un nom et un visage.',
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

interface OnboardingProps {
  onStart: (player: Player) => void;
  /** Partie en cours, que la nouvelle remplacera. */
  current?: { month: number; onKeep: () => void };
}

/** Création du personnage, en trois écrans. */
export function Onboarding({ onStart, current }: OnboardingProps) {
  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState('');
  const [avatarId, setAvatarId] = useState(AVATARS[0].id);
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
      onStart({ firstName, avatarId, profileId, goalId });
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
        <StepTitle {...STEPS[step]} />
        {step === 0 && (
          <Identity
            firstName={firstName}
            avatarId={avatarId}
            onNameChange={setFirstName}
            onAvatarChange={setAvatarId}
          />
        )}
        {step === 0 && !current && (
          <div className="mt-12 max-w-md border-t border-line pt-6">
            <p className="mb-4 text-sm text-pretty text-ink-soft">
              Tu as déjà commencé ailleurs&nbsp;? Reprends ta partie avec son fichier d’export.
            </p>
            <SaveImport current={null} />
          </div>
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
                <ProfileContent profile={profile} />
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
  avatarId: string;
  onNameChange: (firstName: string) => void;
  onAvatarChange: (avatarId: string) => void;
}

function Identity({ firstName, avatarId, onNameChange, onAvatarChange }: IdentityProps) {
  return (
    <div className="mt-10 max-w-md">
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
        className="w-full border-b border-line bg-transparent py-3 text-2xl font-medium transition-colors outline-none placeholder:text-ink-soft/50 focus:border-ink"
      />
      <fieldset className="mt-10">
        <legend className="mb-4 text-sm text-ink-soft">Ton avatar</legend>
        <div className="grid grid-cols-6 gap-3">
          {AVATARS.map(({ id, label }) => (
            <label key={id} className="cursor-pointer">
              <input
                type="radio"
                name="avatar"
                aria-label={label}
                checked={id === avatarId}
                onChange={() => onAvatarChange(id)}
                className="peer sr-only"
              />
              <Avatar
                avatarId={id}
                firstName={firstName}
                className="aspect-square w-full text-lg ring-ink ring-offset-3 ring-offset-canvas transition duration-200 ease-soft peer-checked:ring-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-6 peer-focus-visible:outline-ink-soft"
              />
            </label>
          ))}
        </div>
      </fieldset>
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

function ProfileContent({ profile }: { profile: StartingProfile }) {
  const facts = [
    { label: 'Capital', amount: profile.cash },
    { label: 'Revenus', amount: profile.monthlyIncome },
    { label: 'Dépenses', amount: profile.monthlyExpenses },
  ];
  return (
    <>
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-lg font-medium">{profile.name}</span>
        <span className="shrink-0 text-sm text-ink-soft">{profile.age} ans</span>
      </span>
      <span className="mt-1.5 text-sm text-pretty text-ink-soft">{profile.description}</span>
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
