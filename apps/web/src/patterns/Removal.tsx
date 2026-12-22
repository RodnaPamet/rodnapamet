'use client';

import { Dialog, Notice, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useState } from 'react';
import type { Texts } from './texts.ts';

/** Something is taken away: first the question, then the way back. */
export function Removal({ t }: { readonly t: Texts['index']['removal'] }) {
  const [step, setStep] = useState<'here' | 'asked' | 'gone'>('here');
  return (
    <>
      <RibbonButton
        disabled={step === 'gone'}
        onClick={() => {
          setStep('asked');
        }}
      >
        {t.open}
      </RibbonButton>
      <Dialog
        title={t.title}
        closeLabel={t.close}
        open={step === 'asked'}
        onClose={() => {
          setStep((now) => (now === 'asked' ? 'here' : now));
        }}
      >
        <p>{t.question}</p>
        <RibbonButton
          onClick={() => {
            setStep('gone');
          }}
        >
          {t.confirm}
        </RibbonButton>
      </Dialog>
      <Notice
        action={
          <TextButton
            onClick={() => {
              setStep('here');
            }}
          >
            {t.undo}
          </TextButton>
        }
      >
        {step === 'gone' ? t.done : undefined}
      </Notice>
    </>
  );
}
