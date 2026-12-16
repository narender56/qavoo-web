export const dispatchStates = {
  ACTIVE: 'Active',
  REVIEW: 'Awaiting Support review',
  RETURN_APPROVED: 'Return or uncollected pickup approved',
  RETURNING: 'Returning to kitchen',
  RETURNED: 'Returned to kitchen',
  NOT_COLLECTED: 'Not collected',
};

export const dispatchIssues = {
  UNREACHABLE: 'Customer unreachable',
  WRONG_ADDRESS: 'Incorrect delivery address',
  HANDOFF_FAILED: 'Handoff problem',
  NO_SHOW: 'Customer did not arrive',
  RIDER_UNAVAILABLE: 'Kitchen driver unavailable',
  SAFETY: 'Delivery safety concern',
};

export const dispatchDecisions = {
  RETRY: 'Approve another attempt',
  APPROVE_RETURN: 'Approve recording an unfulfilled outcome',
};

export const pendingDispatch = state => ['REVIEW','RETURN_APPROVED','RETURNING'].includes(state);
