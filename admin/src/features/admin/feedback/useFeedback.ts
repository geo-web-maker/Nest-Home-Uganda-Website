import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiClient, type ApiClient } from '@shared/lib/api/client';
import type {
  ClientOption,
  FormDetail,
  Invite,
  FormListItem,
  FormSummary,
  Paged,
  ResponseItem,
  StandardQuestion,
} from './types';

export const FORMS_PAGE_SIZE = 25;
export const RESPONSES_PAGE_SIZE = 20;

export const formsKey = ['admin', 'feedback', 'forms'] as const;
export const formKey = (id: string) => ['admin', 'feedback', 'form', id] as const;

export function useForms(q: string, page: number, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: [...formsKey, { q, page }],
    queryFn: () =>
      client.get<Paged<FormListItem>>('/admin/feedback', {
        params: { q: q.trim(), page, page_size: FORMS_PAGE_SIZE },
      }),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useForm(id: string, enabled = true, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: formKey(id),
    enabled,
    queryFn: () => client.get<FormDetail>(`/admin/feedback/${encodeURIComponent(id)}`),
  });
}

export function useSummary(id: string, enabled = true, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: ['admin', 'feedback', 'summary', id],
    enabled,
    queryFn: () => client.get<FormSummary>(`/admin/feedback/${encodeURIComponent(id)}/summary`),
  });
}

export function useResponses(id: string, page: number, enabled = true, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: ['admin', 'feedback', 'responses', id, page],
    enabled,
    queryFn: () =>
      client.get<Paged<ResponseItem>>(`/admin/feedback/${encodeURIComponent(id)}/responses`, {
        params: { page, page_size: RESPONSES_PAGE_SIZE },
      }),
    placeholderData: keepPreviousData,
  });
}

export function useStandardQuestions(enabled = true, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: ['admin', 'feedback', 'standard-questions'],
    enabled,
    queryFn: () => client.get<StandardQuestion[]>('/admin/feedback/standard-questions'),
    staleTime: Infinity,
  });
}

export const invitesKey = (id: string) => ['admin', 'feedback', 'invites', id] as const;

export function useInvites(id: string, enabled = true, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: invitesKey(id),
    enabled,
    queryFn: () => client.get<Invite[]>(`/admin/feedback/${encodeURIComponent(id)}/invites`),
  });
}

/** Clients to pick from. Needs `clients:read`, so it is only asked for when the user has it. */
export function useClientOptions(enabled: boolean, client: ApiClient = apiClient) {
  return useQuery({
    queryKey: ['admin', 'feedback', 'client-options'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const result = await client.get<{ items: Array<ClientOption & { status?: string }> }>(
        '/admin/care/clients',
      );
      return result.items
        .filter((c) => c.status !== 'inactive')
        .map((c) => ({ id: c.id, display_name: c.display_name }))
        .sort((a, b) => a.display_name.localeCompare(b.display_name));
    },
  });
}
