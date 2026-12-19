import type { GeoQuestionAnswer } from '@hexamap/shared';
import { DEFIS } from '../content/defis';
import type { GeoDuelReview } from '../lib/defis';

interface DefiReviewDuel {
  challengerId: string;
  opponentId: string;
  challengerPseudo: string | null;
  opponentPseudo: string | null;
}

interface DefiReviewProps {
  review: GeoDuelReview;
  duel: DefiReviewDuel;
  viewerId: string;
}

type ReviewQuestion = GeoDuelReview['questions'][number];

function answerMap(answers: readonly GeoQuestionAnswer[] | null | undefined): Map<string, string> {
  return new Map((answers ?? []).map((answer) => [answer.questionId, answer.optionId]));
}

function scoreOf(
  answers: readonly GeoQuestionAnswer[] | null | undefined,
  correctAnswers: GeoDuelReview['correctAnswers'],
): number {
  let correct = 0;
  for (const answer of answers ?? []) {
    if (correctAnswers[answer.questionId] === answer.optionId) correct += 1;
  }
  return correct;
}

function optionLabel(question: ReviewQuestion, optionId: string | undefined): string | null {
  if (!optionId) return null;
  const option = question.options.find((entry) => entry.id === optionId);
  return option?.label ?? DEFIS.review.notAnswered;
}

function verdictLabel(correct: boolean): string {
  return correct ? DEFIS.review.verdictCorrect : DEFIS.review.verdictWrong;
}

interface ReviewItemProps {
  question: ReviewQuestion;
  review: GeoDuelReview;
  ownAnswerId: string | undefined;
  otherAnswerId: string | undefined;
  otherPseudo: string;
}

function ReviewItem({
  question,
  review,
  ownAnswerId,
  otherAnswerId,
  otherPseudo,
}: ReviewItemProps) {
  const correctOptionId = review.correctAnswers[question.id];
  const correctLabel = optionLabel(question, correctOptionId) ?? DEFIS.review.notAnswered;
  const ownLabel = optionLabel(question, ownAnswerId);
  const ownCorrect = ownAnswerId !== undefined && ownAnswerId === correctOptionId;
  const otherLabel = optionLabel(question, otherAnswerId);
  const otherCorrect = otherAnswerId !== undefined && otherAnswerId === correctOptionId;

  return (
    <li className="rounded-sheet border border-veil bg-cabinet-sunk p-3 text-sm">
      <p className="break-words text-vellum/85">{question.prompt}</p>
      {ownLabel ? (
        <p className={`mt-1 break-words ${ownCorrect ? 'text-ok' : 'text-oxide-text'}`}>
          {DEFIS.review.yourAnswer(ownLabel, verdictLabel(ownCorrect))}
        </p>
      ) : null}
      {otherLabel ? (
        <p className={`mt-1 break-words ${otherCorrect ? 'text-ok' : 'text-oxide-text'}`}>
          {DEFIS.review.otherAnswer(otherPseudo, otherLabel, verdictLabel(otherCorrect))}
        </p>
      ) : null}
      <p className="mt-1 break-words text-brass">{DEFIS.review.correctAnswer(correctLabel)}</p>
    </li>
  );
}

/**
 * Correction détaillée d'un duel : pour chaque question, la réponse du lecteur
 * (et celle de l'adversaire quand elle existe) avec son verdict, puis la bonne
 * réponse. Le composant ne fabrique aucune correction : tout vient de `review`,
 * que le serveur ne fournit à l'adversaire qu'après son propre jeu.
 */
export function DefiReview({ review, duel, viewerId }: DefiReviewProps) {
  const viewerIsChallenger = duel.challengerId === viewerId;
  const ownAnswersRaw = viewerIsChallenger ? review.challengerAnswers : review.opponentAnswers;
  const otherAnswersRaw = viewerIsChallenger ? review.opponentAnswers : review.challengerAnswers;
  const otherPseudo = viewerIsChallenger
    ? (duel.opponentPseudo ?? 'Adversaire')
    : (duel.challengerPseudo ?? 'Adversaire');
  const ownAnswers = answerMap(ownAnswersRaw);
  const otherAnswers = answerMap(otherAnswersRaw);
  const total = review.questions.length;
  const hasOwn = (ownAnswersRaw?.length ?? 0) > 0;
  const hasOther = (otherAnswersRaw?.length ?? 0) > 0;
  const ownScore = scoreOf(ownAnswersRaw, review.correctAnswers);
  const otherScore = scoreOf(otherAnswersRaw, review.correctAnswers);

  return (
    <section
      aria-label={DEFIS.review.regionLabel}
      className="space-y-4 rounded-sheet border border-brass/40 bg-cabinet-raised p-5"
    >
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-brass">
          {DEFIS.review.heading}
        </p>
        {hasOwn ? (
          <p className="mt-1 text-sm leading-relaxed text-vellum/80">
            {DEFIS.review.yourScore(ownScore, total)}
          </p>
        ) : null}
        {hasOther ? (
          <p className="mt-1 text-sm leading-relaxed text-vellum/80">
            {DEFIS.review.otherScore(otherPseudo, otherScore, total)}
          </p>
        ) : null}
      </div>

      <ol className="space-y-3">
        {review.questions.map((question) => (
          <ReviewItem
            key={question.id}
            question={question}
            review={review}
            ownAnswerId={ownAnswers.get(question.id)}
            otherAnswerId={otherAnswers.get(question.id)}
            otherPseudo={otherPseudo}
          />
        ))}
      </ol>
    </section>
  );
}
