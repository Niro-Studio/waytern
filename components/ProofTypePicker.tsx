"use client";

import { ProofIcon } from "@/components/Icons2";
import { useI18n } from "@/components/I18n";
import { PROOF_TYPES, toggleProofType, type ProofType } from "@/lib/categories";

/** Pill buttons for the proof types of a milestone. Pick one or several; at least one stays selected. */
export function ProofTypePicker({
  value,
  onChange,
  fieldName,
  error,
}: {
  value: ProofType[];
  onChange: (next: ProofType[]) => void;
  fieldName?: string;
  error?: React.ReactNode;
}) {
  const { t } = useI18n();
  const c = t.create;
  return (
    <fieldset className="proof-set">
      <legend>{c.proofType}</legend>
      <div className="proof-opts" role="group" aria-label={c.proofType}>
        {PROOF_TYPES.map((proof) => (
          <button
            key={proof}
            type="button"
            aria-pressed={value.includes(proof)}
            data-field={proof === (value[0] ?? "link") ? fieldName : undefined}
            onClick={() => onChange(toggleProofType(value, proof))}
          >
            <ProofIcon proof={proof} size={16} /> {c.proofs[proof]}
          </button>
        ))}
      </div>
      <span className="fine">{c.proofHelp}</span>
      {error}
    </fieldset>
  );
}
