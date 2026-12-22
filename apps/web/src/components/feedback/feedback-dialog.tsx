import {
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  FEEDBACK_SCREENSHOT_MAX_BYTES,
  FEEDBACK_SCREENSHOT_MIMES,
  FEEDBACK_TYPES,
  type FeedbackType,
} from '@hexamap/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  type ChangeEvent,
  type FormEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { FEEDBACK_UI } from '../../content/feedback';
import {
  type FeedbackRequest,
  type FeedbackSubmissionResult,
  feedbackErrorMessage,
  invalidateFeedbackQueries,
  routePagePattern,
  submitFeedback,
} from '../../lib/feedback';
import { outlineButtonClass, primaryButtonClass } from '../ui/button-classes';
import { Sheet } from '../ui/sheet';

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface FieldError {
  field: 'message' | 'screenshot';
  message: string;
}

function validateScreenshot(file: File): string | null {
  if (!(FEEDBACK_SCREENSHOT_MIMES as readonly string[]).includes(file.type)) {
    return FEEDBACK_UI.errors.screenshotType;
  }
  if (file.size > FEEDBACK_SCREENSHOT_MAX_BYTES) {
    return FEEDBACK_UI.errors.screenshotSize;
  }
  return null;
}

function validateFeedback(message: string, screenshot: File | null): FieldError | null {
  const trimmed = message.trim();
  if (trimmed.length < FEEDBACK_MESSAGE_MIN) {
    return { field: 'message', message: FEEDBACK_UI.errors.messageMin };
  }
  if (trimmed.length > FEEDBACK_MESSAGE_MAX) {
    return { field: 'message', message: FEEDBACK_UI.errors.messageMax };
  }
  if (screenshot) {
    const screenshotError = validateScreenshot(screenshot);
    if (screenshotError) return { field: 'screenshot', message: screenshotError };
  }
  return null;
}

const choiceClass =
  'press relative inline-flex min-h-11 cursor-pointer items-center justify-center rounded-sheet border px-4 font-mono text-xs uppercase tracking-[0.14em] transition-colors duration-150 focus-within:ring-2 focus-within:ring-brass/60';

function FeedbackSuccess({
  id,
  result,
  onClose,
}: {
  id: string;
  result: FeedbackSubmissionResult;
  onClose: () => void;
}) {
  const statusRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    statusRef.current?.focus();
  }, []);

  return (
    <div className="mt-4">
      <p
        ref={statusRef}
        id={id}
        role="status"
        tabIndex={-1}
        className="rounded-sheet border border-brass/30 bg-brass/5 p-3 text-sm leading-relaxed text-vellum/85 focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
      >
        {FEEDBACK_UI.success.body(result.number)}
      </p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link to="/guichet" onClick={onClose} className={outlineButtonClass}>
          {FEEDBACK_UI.success.link}
        </Link>
        <button type="button" onClick={onClose} className={primaryButtonClass}>
          {FEEDBACK_UI.actions.close}
        </button>
      </div>
    </div>
  );
}

interface FeedbackFormProps {
  type: FeedbackType;
  message: string;
  screenshot: File | null;
  messageError: string | null;
  screenshotError: string | null;
  apiError: string | null;
  pending: boolean;
  warningId: string;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onTypeChange: (type: FeedbackType) => void;
  onMessageChange: (value: string) => void;
  onScreenshotChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveScreenshot: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

function FeedbackForm({
  type,
  message,
  screenshot,
  messageError,
  screenshotError,
  apiError,
  pending,
  warningId,
  fileInputRef,
  onTypeChange,
  onMessageChange,
  onScreenshotChange,
  onRemoveScreenshot,
  onSubmit,
  onClose,
}: FeedbackFormProps) {
  const messageId = useId();
  const messageErrorId = useId();
  const screenshotId = useId();
  const screenshotHintId = useId();
  const screenshotErrorId = useId();
  const apiErrorId = useId();
  const screenshotDescribedBy = screenshotError
    ? `${screenshotHintId} ${screenshotErrorId}`
    : screenshotHintId;

  return (
    <form className="mt-4" onSubmit={onSubmit} noValidate>
      <fieldset>
        <legend className="font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60">
          {FEEDBACK_UI.type.legend}
        </legend>
        <div className="mt-2 flex gap-2">
          {FEEDBACK_TYPES.map((option) => {
            const checked = type === option;
            return (
              <label
                key={option}
                className={`${choiceClass} ${
                  checked
                    ? 'border-brass bg-brass/10 text-brass'
                    : 'border-veil text-vellum/70 hover:border-brass/50 hover:text-vellum'
                }`}
              >
                <input
                  type="radio"
                  name="feedback-type"
                  value={option}
                  checked={checked}
                  onChange={() => onTypeChange(option)}
                  className="sr-only"
                />
                {FEEDBACK_UI.type[option]}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label
        htmlFor={messageId}
        className="mt-4 block font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60"
      >
        {FEEDBACK_UI.message.label}
      </label>
      <textarea
        id={messageId}
        value={message}
        onChange={(event) => onMessageChange(event.currentTarget.value)}
        placeholder={FEEDBACK_UI.message.placeholders[type]}
        rows={5}
        maxLength={FEEDBACK_MESSAGE_MAX}
        aria-invalid={messageError ? 'true' : undefined}
        aria-describedby={messageError ? messageErrorId : undefined}
        className="mt-2 w-full resize-y rounded-sheet border border-veil bg-cabinet px-3 py-2 text-sm leading-relaxed text-vellum placeholder:text-vellum/55 focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
      />
      {messageError ? (
        <p id={messageErrorId} role="alert" className="mt-2 text-sm text-danger">
          {messageError}
        </p>
      ) : null}

      <label
        htmlFor={screenshotId}
        className="mt-4 block font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/60"
      >
        {FEEDBACK_UI.screenshot.label}
      </label>
      <input
        ref={fileInputRef}
        id={screenshotId}
        type="file"
        accept={FEEDBACK_UI.screenshot.accept}
        onChange={onScreenshotChange}
        aria-invalid={screenshotError ? 'true' : undefined}
        aria-describedby={screenshotDescribedBy}
        className="mt-2 block w-full text-sm text-vellum/70 file:mr-3 file:min-h-11 file:rounded-sheet file:border file:border-brass/50 file:bg-transparent file:px-4 file:font-mono file:text-xs file:uppercase file:tracking-[0.14em] file:text-brass hover:file:border-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none"
      />
      <p id={screenshotHintId} className="mt-1.5 text-xs leading-relaxed text-vellum/55">
        {FEEDBACK_UI.screenshot.hint}
      </p>
      {screenshot ? (
        <div className="mt-2 flex items-center justify-between gap-3">
          <span className="min-w-0 truncate font-mono text-[11px] text-vellum/70">
            {screenshot.name}
          </span>
          <button
            type="button"
            onClick={onRemoveScreenshot}
            disabled={pending}
            className="press inline-flex min-h-11 shrink-0 items-center font-mono text-[11px] uppercase tracking-[0.14em] text-vellum/55 hover:text-brass focus-visible:ring-2 focus-visible:ring-brass/60 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
          >
            {FEEDBACK_UI.screenshot.remove}
          </button>
        </div>
      ) : null}
      {screenshotError ? (
        <p id={screenshotErrorId} role="alert" className="mt-2 text-sm text-danger">
          {screenshotError}
        </p>
      ) : null}

      <p
        id={warningId}
        className="mt-4 rounded-sheet border border-brass/30 bg-brass/5 p-3 text-sm leading-relaxed text-brass/90"
      >
        {FEEDBACK_UI.warning}
      </p>

      {apiError ? (
        <div id={apiErrorId} role="alert" className="mt-3 text-sm text-danger">
          {apiError}
        </div>
      ) : null}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} disabled={pending} className={outlineButtonClass}>
          {FEEDBACK_UI.actions.close}
        </button>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className={primaryButtonClass}
        >
          {pending ? FEEDBACK_UI.actions.sending : FEEDBACK_UI.actions.submit}
        </button>
      </div>
    </form>
  );
}

/** Dialogue d’envoi d’un bug ou d’une suggestion vers le dépôt GitHub. */
export function FeedbackDialog({ open, onOpenChange }: FeedbackDialogProps) {
  const titleId = useId();
  const warningId = useId();
  const successId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queryClient = useQueryClient();
  const pagePattern = useRouterState({
    select: (state) => routePagePattern(state.matches, state.location.pathname),
  });

  const [type, setType] = useState<FeedbackType>('bug');
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<FeedbackSubmissionResult | null>(null);

  const mutation = useMutation({
    mutationFn: (request: FeedbackRequest) =>
      submitFeedback(request, undefined, { page: pagePattern }),
  });
  const pending = mutation.isPending;

  useEffect(() => {
    if (open) return;
    setType('bug');
    setMessage('');
    setScreenshot(null);
    setMessageError(null);
    setScreenshotError(null);
    setApiError(null);
    setResult(null);
  }, [open]);

  function resetForm(): void {
    setType('bug');
    setMessage('');
    setScreenshot(null);
    setMessageError(null);
    setScreenshotError(null);
    setApiError(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function closeDialog(): void {
    if (pending) return;
    resetForm();
    onOpenChange(false);
  }

  function handleScreenshotChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.[0] ?? null;
    setScreenshot(file);
    setApiError(null);
    setScreenshotError(file ? validateScreenshot(file) : null);
  }

  function handleRemoveScreenshot(): void {
    setScreenshot(null);
    setScreenshotError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (pending) return;
    setApiError(null);
    const validation = validateFeedback(message, screenshot);
    setMessageError(validation?.field === 'message' ? validation.message : null);
    setScreenshotError(validation?.field === 'screenshot' ? validation.message : null);
    if (validation) return;

    mutation.mutate(
      { type, message: message.trim(), screenshot },
      {
        onSuccess: async (submission) => {
          await invalidateFeedbackQueries(queryClient);
          setResult(submission);
        },
        onError: (error) => {
          setApiError(feedbackErrorMessage(error));
        },
      },
    );
  }

  if (!open) return null;

  return (
    <Sheet
      motion="rise-mobile"
      labelledBy={titleId}
      describedBy={result ? successId : warningId}
      locked={pending}
      onClose={closeDialog}
      containerClassName="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto p-4 sm:items-center"
      panelClassName="relative z-50 w-full max-w-lg rounded-sheet border border-brass/30 bg-cabinet-raised p-5 shadow-lifted"
      header={() => (
        <div>
          <h2 id={titleId} className="font-display text-lg text-vellum">
            {FEEDBACK_UI.title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-vellum/65">{FEEDBACK_UI.intro}</p>
        </div>
      )}
    >
      {result ? (
        <FeedbackSuccess id={successId} result={result} onClose={closeDialog} />
      ) : (
        <FeedbackForm
          type={type}
          message={message}
          screenshot={screenshot}
          messageError={messageError}
          screenshotError={screenshotError}
          apiError={apiError}
          pending={pending}
          warningId={warningId}
          fileInputRef={fileInputRef}
          onTypeChange={(next) => {
            setType(next);
            setMessageError(null);
          }}
          onMessageChange={(value) => {
            setMessage(value);
            if (messageError) setMessageError(null);
          }}
          onScreenshotChange={handleScreenshotChange}
          onRemoveScreenshot={handleRemoveScreenshot}
          onSubmit={handleSubmit}
          onClose={closeDialog}
        />
      )}
    </Sheet>
  );
}
