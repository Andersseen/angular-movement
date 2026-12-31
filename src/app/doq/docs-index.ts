import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { injectContentFiles } from '@analogjs/content';
import {
  type DoqDocument,
  type DoqDocumentAttributes,
  normalizeDoqDocument,
  sortDoqDocuments,
} from '@doqs/analog';
import { doqPaths } from '../../doq.paths';

interface DocsGroup {
  readonly title: string;
  readonly id: string;
  readonly documents: readonly DoqDocument[];
}

/**
 * The `/docs` index, one section per group in reading order. Doqs renders a single grid with every document;
 * it is hidden in `styles.css` (docs/integrations/doqs-feedback.md). The generated reference is one card.
 */
@Component({
  selector: 'app-docs-index',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups; track group.id) {
      <section class="docs-index-group" [attr.aria-labelledby]="group.id">
        <h2 [id]="group.id">{{ group.title }}</h2>
        <ul>
          @for (document of group.documents; track document.routePath) {
            <li>
              <a class="docs-index-link" [routerLink]="document.routePath">
                <strong>{{ document.title }}</strong>
                <span>{{ document.description }}</span>
              </a>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class DocsIndex {
  protected readonly groups: readonly DocsGroup[] = this.#read();

  #read(): readonly DocsGroup[] {
    const { contentDirectory, basePath } = doqPaths;
    const files = injectContentFiles<DoqDocumentAttributes>((file) =>
      file.filename.includes(`/content/${contentDirectory}/`),
    );
    const documents = sortDoqDocuments(
      files
        .map((file) => normalizeDoqDocument(file, contentDirectory, basePath))
        .filter((document) => document !== null),
    ).filter((document) => !document.routePath.startsWith(`${basePath}/reference/`));

    return [...new Set(documents.map((document) => document.group ?? 'Other'))].map((title) => ({
      title,
      id: `docs-group-${title.toLowerCase().replace(/\W+/g, '-')}`,
      documents: documents.filter((document) => (document.group ?? 'Other') === title),
    }));
  }
}
