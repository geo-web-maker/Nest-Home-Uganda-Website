import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { fieldProblems } from '../../../admin-native/connection';
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@shared/components/ui/Button";
import { Checkbox } from "@shared/components/ui/Checkbox";
import { Field } from "@shared/components/ui/Field";
import { MoreActions } from "../../../components/admin/MoreActions";
import { apiClient } from "@shared/lib/api/client";
import {
  BRAND_COLOURS,
  COLOUR_KEYS,
  DECORS,
  MAX_BANNER,
  MAX_THEMES,
  hasProblem,
  newTheme,
  scheduleProblem,
  withMode,
  type HolidayTheme,
} from "./holidayThemes";
import styles from "./SettingsPage.module.css";

type Props = { saved: HolidayTheme[]; canWrite: boolean };

/** Settings → Appearance → Holiday themes. Saves the whole list to `theme.seasonal`. */
export function HolidayThemesPanel({ saved, canWrite }: Props) {
  const { t } = useTranslation("admin");
  const client = useQueryClient();
  const [list, setList] = useState<HolidayTheme[]>(saved);
  const [newName, setNewName] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => setList(saved), [saved]);

  const save = useMutation({
    mutationFn: () =>
      apiClient.patch("/admin/settings/theme", { seasonal: list }),
    onSuccess: async () => {
      setDone(true);
      await client.invalidateQueries({ queryKey: ["admin", "settings"] });
      await client.invalidateQueries({ queryKey: ["site"] });
    },
  });
  const edit = (id: string, patch: Partial<HolidayTheme>) => {
    setDone(false);
    setList((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };
  const blocked = hasProblem(list);

  return (
    <section className={styles.holidays} aria-labelledby="holiday-themes-title">
      <h3 id="holiday-themes-title">{t("settings.seasonal.title")}</h3>
      <p className={styles.note}>{t("settings.seasonal.note")}</p>
      <ul className={styles.themeList}>
        {list.map((item) => {
          const problem = scheduleProblem(item);
          const colours = { ...BRAND_COLOURS, ...(item.colours ?? {}) };
          return (
            <li key={item.id} className={styles.theme}>
              <details
                className={styles.themeDetails}
                open={item.mode === "on" ? true : undefined}
              >
                <summary className={styles.themeSummary}>
                  <span className={styles.themeName}>{item.name}</span>
                  <span
                    className={item.mode === "on" ? styles.live : styles.status}
                  >
                    {item.mode === "on"
                      ? t("settings.seasonal.showingNow")
                      : t(`settings.seasonal.mode.${item.mode}`)}
                  </span>
                  <span className={styles.dots} aria-hidden="true">
                    {COLOUR_KEYS.map((key) => (
                      <i key={key} style={{ background: colours[key] }} />
                    ))}
                  </span>
                </summary>
                <div className={styles.themeBody}>
                  <fieldset className={styles.modeSet} disabled={!canWrite}>
                    <legend>{t("settings.seasonal.switch")}</legend>
                    <div className={styles.segmented}>
                      {(["off", "on", "scheduled"] as const).map((mode) => (
                        <label key={mode} className={styles.segment}>
                          <input
                            type="radio"
                            name={`mode-${item.id}`}
                            value={mode}
                            checked={item.mode === mode}
                            onChange={() => {
                              setDone(false);
                              setList((current) =>
                                withMode(current, item.id, mode),
                              );
                            }}
                          />
                          <span>{t(`settings.seasonal.mode.${mode}`)}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  {item.mode === "scheduled" && (
                    <div className={styles.dateRow}>
                      <Field
                        type="date"
                        label={t("settings.seasonal.start")}
                        value={item.start ?? ""}
                        disabled={!canWrite}
                        onChange={(event) =>
                          edit(item.id, { start: event.target.value })
                        }
                      />
                      <Field
                        type="date"
                        label={t("settings.seasonal.end")}
                        value={item.end ?? ""}
                        disabled={!canWrite}
                        onChange={(event) =>
                          edit(item.id, { end: event.target.value })
                        }
                      />
                      <Checkbox
                        label={t("settings.seasonal.repeat")}
                        checked={Boolean(item.repeat_yearly)}
                        disabled={!canWrite}
                        onChange={(event) =>
                          edit(item.id, { repeat_yearly: event.target.checked })
                        }
                      />
                      {problem && (
                        <Notice tone="error">
                          {t(`settings.seasonal.problem.${problem}`)}
                        </Notice>
                      )}
                    </div>
                  )}
                  <Field
                    kind="select"
                    label={t("settings.seasonal.decor")}
                    value={item.decor ?? "none"}
                    disabled={!canWrite}
                    onChange={(event) =>
                      edit(item.id, {
                        decor: event.target.value as HolidayTheme["decor"],
                      })
                    }
                  >
                    {DECORS.map((decor) => (
                      <option key={decor} value={decor}>
                        {t(`settings.seasonal.decors.${decor}`)}
                      </option>
                    ))}
                  </Field>
                  <Field
                    label={t("settings.seasonal.banner")}
                    value={item.banner ?? ""}
                    maxLength={MAX_BANNER}
                    disabled={!canWrite}
                    onChange={(event) =>
                      edit(item.id, { banner: event.target.value })
                    }
                  />
                  <div className={styles.swatches}>
                    {COLOUR_KEYS.map((key) => (
                      <label key={key} className={styles.swatch}>
                        <input
                          type="color"
                          value={colours[key]}
                          disabled={!canWrite}
                          onChange={(event) =>
                            edit(item.id, {
                              colours: {
                                ...colours,
                                [key]: event.target.value.toUpperCase(),
                              },
                            })
                          }
                        />
                        <span>{t(`settings.seasonal.colours.${key}`)}</span>
                      </label>
                    ))}
                  </div>
                  <div
                    className={styles.preview}
                    role="img"
                    aria-label={t("settings.seasonal.preview")}
                    style={{ background: colours.mint, color: colours.forest }}
                  >
                    {item.banner ? (
                      <span
                        className={styles.previewBanner}
                        style={{ background: colours.forest, color: "#F2F8F6" }}
                      >
                        {item.banner}
                      </span>
                    ) : null}
                    <span
                      className={styles.previewAccent}
                      style={{ background: colours.gold }}
                    />
                    <span
                      className={styles.previewAccent}
                      style={{ background: colours.leaf }}
                    />
                  </div>
                  {canWrite && (
                    <div className={styles.themeFoot}>
                      <MoreActions
                        size="compact"
                        actions={[
                          {
                            label: t("settings.seasonal.remove"),
                            danger: true,
                            onSelect: () => {
                              setDone(false);
                              setList((current) =>
                                current.filter((other) => other.id !== item.id),
                              );
                            },
                          },
                        ]}
                      />
                    </div>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {canWrite && (
        <div className={styles.addRow}>
          <Field
            label={t("settings.seasonal.newName")}
            value={newName}
            maxLength={60}
            onChange={(event) => setNewName(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!newName.trim() || list.length >= MAX_THEMES}
            onClick={() => {
              setList((current) => [...current, newTheme(newName, current)]);
              setNewName("");
              setDone(false);
            }}
          >
            {t("settings.seasonal.add")}
          </Button>
        </div>
      )}
      {save.isError && <Notice tone="error">{fieldProblems(save.error) ?? t("settings.saveError")}</Notice>}
      {done && !save.isPending && (
        <p role="status">{t("settings.seasonal.saved")}</p>
      )}
      {canWrite && (
        <div className={styles.actions}>
          <Button
            type="button"
            disabled={blocked || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending
              ? t("settings.saving")
              : t("settings.seasonal.save")}
          </Button>
        </div>
      )}
    </section>
  );
}
