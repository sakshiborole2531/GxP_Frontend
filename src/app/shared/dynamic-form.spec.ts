import { TestBed } from '@angular/core/testing';
import { ApiService } from '../core/api';
import { FormView, Layout } from '../core/models';
import { DynamicForm } from './dynamic-form';
import { Loader } from './ui';

const layout: Layout = {
  id: '', name: 'Test', steps: [], signature: true, recall: true, buttons: [],
  fields: [
    { id: '1', k: 'title', l: 'Title', t: 'text' }, { id: '2', k: 'secret', l: 'Secret', t: 'text' }, { id: '3', k: 'p', l: 'Second page', t: 'page' }, { id: '4', k: 'level', l: 'Level', t: 'radio', opts: ['Low', 'High'] }
  ]
};
const state = (visible: boolean, required = false) => ({ visible, readOnly: false, required, locked: false });
const view = (errors = {}): FormView => ({ data: { title: 'A' }, states: { title: state(true, true), secret: state(false), level: state(true, true) }, options: { level: ['Low', 'High'] }, errors });

describe('DynamicForm', () => {
  function create(evaluate = async () => view({ level: 'Level is required.' })) {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: { evaluate } }] });
    const fixture = TestBed.createComponent(DynamicForm);
    fixture.componentRef.setInput('layout', layout);
    fixture.componentRef.setInput('initial', view());
    fixture.componentRef.setInput('applicationId', 'a1');
    fixture.detectChanges();
    return fixture;
  }

  it('shows only the fields the server marks as visible', () => {
    const text = create().nativeElement.textContent as string;
    expect(text).toContain('Title');
    expect(text).not.toContain('Secret');
  });

  it('opens the page with the first error after a check', async () => {
    const fixture = create();
    expect(await fixture.componentInstance.check()).toBe(false);
    fixture.detectChanges();
    expect(fixture.componentInstance.current()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Level is required.');
  });

  it('keeps what was typed while the server was calculating', async () => {
    let answer: (value: FormView) => void = () => undefined;
    const fixture = create(() => new Promise<FormView>(resolve => (answer = resolve)));
    const form = fixture.componentInstance;
    const running = form.check();
    form.data.update(data => ({ ...data, title: 'typed later' }));
    answer({ ...view(), data: { title: 'A', level: 'Low' } });
    await running;
    expect(form.data()).toEqual({ title: 'typed later', level: 'Low' });
  });
});

describe('Loader', () => {
  it('ignores an answer that is older than the last request', async () => {
    const answers: ((value: string) => void)[] = [];
    const loader = new Loader(() => new Promise<string>(resolve => answers.push(resolve)));
    const first = loader.load();
    const second = loader.load();
    answers[1]('new');
    answers[0]('old');
    await Promise.all([first, second]);
    expect(loader.value()).toBe('new');
  });
});
