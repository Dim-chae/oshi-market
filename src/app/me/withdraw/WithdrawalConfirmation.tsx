"use client";

import { useEffect, useId, useRef } from "react";

export function WithdrawalConfirmation({ cancel, onDismiss, onConfirm }: {
  cancel: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={onDismiss}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded border-0 bg-card p-5 text-ink backdrop:bg-ink/40">
      <h2 id={titleId} className="text-base font-bold">{cancel ? "탈퇴 신청을 취소하시겠습니까?" : "회원 탈퇴를 신청하시겠습니까?"}</h2>
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onDismiss}
          className="min-h-11 flex-1 rounded bg-chip text-sm focus-visible:outline-2">돌아가기</button>
        <button type="button" onClick={onConfirm}
          className="min-h-11 flex-1 rounded bg-accent text-sm font-bold text-white focus-visible:outline-2">{cancel ? "신청 취소" : "탈퇴 신청"}</button>
      </div>
    </dialog>
  );
}
