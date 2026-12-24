import { typedKeys } from '../../shared/objects';
import type { StairFormSpec } from './stairFormKit';
import { builtForms } from './stairFormsBuilt';
import { outdoorForms } from './stairFormsOutdoors';

const forms = { ...builtForms, ...outdoorForms };

/** A stair form that belongs to one kind of place, on top of the plain ones any builder uses (`StairForm`). */
export type SignatureForm = keyof typeof forms;

export const signatureForms: Record<SignatureForm, StairFormSpec> = forms;

/** The signature forms, in their order. */
export const signatureFormNames = typedKeys(forms);

export const isSignatureForm = (form: string): form is SignatureForm => form in forms;
