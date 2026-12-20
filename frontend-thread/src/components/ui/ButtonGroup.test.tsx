import { render } from '@testing-library/react';
import { ButtonGroup } from './ButtonGroup';

const group = (ui: React.ReactElement) => render(ui).container.querySelector('[data-button-group]') as HTMLElement;

describe('ButtonGroup', () => {
  it('has space above by default and opts out with flush', () => {
    expect(group(<ButtonGroup><button>Retry</button></ButtonGroup>).className).toMatch(/space/);
    expect(group(<ButtonGroup flush><button>Retry</button></ButtonGroup>).className).toMatch(/flush/);
  });

  it('stacks on a phone only when asked', () => {
    expect(group(<ButtonGroup><button>Retry</button></ButtonGroup>).className).not.toMatch(/stack/);
    expect(group(<ButtonGroup stack><button>Retry</button></ButtonGroup>).className).toMatch(/stack/);
  });
});
