/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import type { components } from './api';

type Schemas = components['schemas'];

export type UserPublic = Schemas['UserPublic'];
export type TokenResponse = Schemas['TokenResponse'];
export type EnquiryListItem = Schemas['EnquiryListItem'];
export type ServicePublic = Schemas['ServicePublicCard'] & { hero_image_url?: string | null };
export type ServicePublicDetail = Schemas['ServicePublicDetail'] & { hero_image_url?: string | null };
export type EnquiryPage = Schemas['Page_EnquiryListItem_'];
