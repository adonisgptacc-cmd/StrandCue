import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeletionScreen } from '../../apps/mobile/src/screens/DeletionScreen';

const mocks=vi.hoisted(()=>({request:vi.fn(),cancel:vi.fn(),status:vi.fn(),uuid:vi.fn(),
  cancelMessage:vi.fn((message:string)=>message.includes('recent-auth-required')
    ? 'For your security, sign out and sign in again, then retry deletion.'
    : 'Deletion could not be cancelled.')}));
vi.mock('react-native',()=>{
  const host=(tag:string)=>{
    function Host({children,...props}:{children?:unknown}&Record<string,unknown>) {return createElement(tag,props,children as never);}
    Host.displayName=`Mock${tag}`;
    return Host;
  };
  return {ScrollView:host('main'),Text:host('span'),TextInput:host('input'),View:host('div'),Pressable:host('button'),StyleSheet:{create:(v:unknown)=>v}};
});
vi.mock('../../apps/mobile/src/owner-device-data',()=>({clearOwnerDeviceData:vi.fn(async()=>undefined)}));
vi.mock('expo-crypto',()=>({randomUUID:mocks.uuid}));
vi.mock('../../apps/mobile/src/deletion-api',()=>({requestDeletion:mocks.request,cancelDeletion:mocks.cancel,statusDeletion:mocks.status,
  deletionCancelMessage:mocks.cancelMessage,
  deletionStatusMessage:()=>'',recentAuthMessage:(m:string)=>m}));

const active={accountStatus:'active',tombstoneExists:false,deletedAt:null,purgeCompletedAt:null,deletionReason:null};
let consoleSpy:ReturnType<typeof vi.spyOn>;
const originalConsoleError=console.error.bind(console);
beforeAll(()=>{
  (globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT=true;
  consoleSpy=vi.spyOn(console,'error');
});
afterAll(()=>consoleSpy.mockRestore());
beforeEach(()=>{
  vi.resetAllMocks();
  consoleSpy.mockImplementation((message?:unknown,...details:unknown[])=>{
    if(String(message).includes('react-test-renderer is deprecated')) return;
    originalConsoleError(message,...details);
  });
  mocks.uuid.mockReturnValueOnce('first-operation').mockReturnValue('next-operation');
  mocks.status.mockResolvedValue(active);
});
function input(renderer:ReactTestRenderer,label:string,value:string) {
  renderer.root.find(n=>n.type==='input'&&n.props.accessibilityLabel===label).props.onChangeText(value);
}
function press(renderer:ReactTestRenderer,label:string) {
  renderer.root.find(n=>n.type==='button'&&n.props.accessibilityLabel===label).props.onPress();
}
describe('account deletion screen retry behavior',()=>{
  it('retries a lost response using the same request and offers status refresh',async()=>{
    mocks.request.mockRejectedValueOnce(new Error('Connection interrupted')).mockResolvedValueOnce({accountStatus:'deleting'});
    let renderer!:ReactTestRenderer;
    await act(async()=>{renderer=create(createElement(DeletionScreen, {owner: 'owner-a'}));});
    await act(async()=>{input(renderer,'Reason for deletion','Original reason');input(renderer,'Deletion confirmation','DELETE MY ACCOUNT');});
    await act(async()=>{press(renderer,'Delete my account');});
    expect(mocks.request).toHaveBeenNthCalledWith(1,'first-operation','Original reason');
    expect(renderer.root.find(n=>n.type==='input'&&n.props.accessibilityLabel==='Reason for deletion').props.editable).toBe(false);
    expect(renderer.root.find(n=>n.type==='button'&&n.props.accessibilityLabel==='Refresh status')).toBeDefined();
    await act(async()=>{input(renderer,'Reason for deletion','Changed reason');press(renderer,'Retry deletion');});
    expect(mocks.request).toHaveBeenNthCalledWith(2,'first-operation','Original reason');
    await act(async()=>renderer.unmount());
  });
  it('refreshes status after a lost response so cancellation remains reachable',async()=>{
    mocks.request.mockRejectedValueOnce(new Error('Connection interrupted'));
    let renderer!:ReactTestRenderer;
    await act(async()=>{renderer=create(createElement(DeletionScreen, {owner: 'owner-a'}));});
    await act(async()=>input(renderer,'Deletion confirmation','DELETE MY ACCOUNT'));
    await act(async()=>press(renderer,'Delete my account'));
    mocks.status.mockResolvedValueOnce({...active,accountStatus:'deleting',tombstoneExists:true});
    await act(async()=>press(renderer,'Refresh status'));
    expect(renderer.root.find(n=>n.type==='button'&&n.props.accessibilityLabel==='Cancel deletion')).toBeDefined();
    mocks.cancel.mockResolvedValueOnce({accountStatus:'active'});
    await act(async()=>press(renderer,'Cancel deletion'));
    await act(async()=>input(renderer,'Deletion confirmation','DELETE MY ACCOUNT'));
    mocks.request.mockResolvedValueOnce({accountStatus:'deleting'});
    await act(async()=>press(renderer,'Delete my account'));
    expect(mocks.request).toHaveBeenLastCalledWith('next-operation',null);
    await act(async()=>renderer.unmount());
  });
  it('routes a stale-credential cancellation failure through the cancel copy mapper, never raw text',async()=>{
    mocks.status.mockResolvedValue({...active,accountStatus:'deleting',tombstoneExists:true});
    mocks.cancel.mockRejectedValueOnce(new Error('recent-auth-required'));
    let renderer!:ReactTestRenderer;
    await act(async()=>{renderer=create(createElement(DeletionScreen, {owner: 'owner-a'}));});
    await act(async()=>{press(renderer,'Refresh status');});
    await act(async()=>{press(renderer,'Cancel deletion');});
    expect(mocks.cancelMessage).toHaveBeenCalledWith('recent-auth-required');
    const alert=renderer.root.find(n=>n.props.accessibilityRole==='alert');
    expect(String(alert.props.children)).toContain('sign in again');
    expect(String(alert.props.children)).not.toContain('recent-auth-required');
    await act(async()=>renderer.unmount());
  });
  it('shows a load failure when the initial account status cannot be read',async()=>{
    mocks.status.mockRejectedValueOnce(new Error('connection lost'));
    let renderer!:ReactTestRenderer;
    await act(async()=>{renderer=create(createElement(DeletionScreen, {owner: 'owner-a'}));});
    // The module mock passes status-load errors through; the real-module
    // fallback copy is pinned in deletion.test.ts. This pins the catch path.
    const alert=renderer.root.find(n=>n.props.accessibilityRole==='alert');
    expect(String(alert.props.children)).toBe('connection lost');
    await act(async()=>renderer.unmount());
  });
  it('refuses a deletion request until the confirmation text matches',async()=>{
    let renderer!:ReactTestRenderer;
    await act(async()=>{renderer=create(createElement(DeletionScreen, {owner: 'owner-a'}));});
    await act(async()=>{input(renderer,'Deletion confirmation','DELETE');});
    await act(async()=>{press(renderer,'Delete my account');});
    expect(mocks.request).not.toHaveBeenCalled();
    const alert=renderer.root.find(n=>n.props.accessibilityRole==='alert');
    expect(String(alert.props.children)).toContain('DELETE MY ACCOUNT');
    await act(async()=>renderer.unmount());
  });
});
