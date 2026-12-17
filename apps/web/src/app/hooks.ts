import { createAsyncThunk } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import type { ApiErrorPayload } from '../shared/api/http-client';
import type { AppDispatch, RootState, ThunkExtra } from './store';

/** Hooks tipados: los componentes usan estos en vez de useDispatch/useSelector sin tipos. */
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

/** createAsyncThunk con el estado, el dispatch, las dependencias y el error ya tipados. */
export const createAppAsyncThunk = createAsyncThunk.withTypes<{
  state: RootState;
  dispatch: AppDispatch;
  extra: ThunkExtra;
  rejectValue: ApiErrorPayload;
}>();
