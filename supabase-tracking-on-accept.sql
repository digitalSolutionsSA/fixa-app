-- Live tracking starts when the provider ACCEPTS a job (the app sets en_route_at at the
-- same time as status = 'active'). Run this once so the customer gets ONE notification
-- ("Job Accepted — tap Track to follow them live") instead of two.
-- Safe to re-run. Optional: tracking works without it.

create or replace function notify_on_job_change()
returns trigger language plpgsql security definer as $$
begin
  -- New job created → notify provider
  if TG_OP = 'INSERT' then
    insert into notifications (user_id, title, body, type, job_id)
    values (
      NEW.provider_id,
      'New Job Request 🔔',
      NEW.consumer_name || ' needs help with: ' || NEW.title || ' in ' || NEW.location || '.',
      'info',
      NEW.id
    );
    return NEW;
  end if;

  -- Provider accepts → notify consumer
  if NEW.status = 'active' and OLD.status = 'pending' then
    insert into notifications (user_id, title, body, type, job_id)
    values (
      NEW.consumer_id,
      'Job Accepted! 🎉',
      NEW.provider_name || ' accepted your request for: ' || NEW.title || '. Tap Track to follow them live on the map.',
      'success',
      NEW.id
    );
  end if;

  -- Provider declines → notify consumer
  if NEW.status = 'declined' and OLD.status = 'pending' then
    insert into notifications (user_id, title, body, type, job_id)
    values (
      NEW.consumer_id,
      'Job Declined',
      NEW.provider_name || ' is unavailable. Try another provider.',
      'warning',
      NEW.id
    );
  end if;

  -- Job completed → notify consumer
  if NEW.status = 'completed' and OLD.status = 'active' then
    insert into notifications (user_id, title, body, type, job_id)
    values (
      NEW.consumer_id,
      'Job Complete ✅',
      NEW.title || ' is done. Please leave a review for ' || NEW.provider_name || '.',
      'info',
      NEW.id
    );
  end if;

  return NEW;
end;
$$;


create or replace function public.on_job_tracking_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Accepting a job now starts tracking at the same moment; the "Job Accepted" message
  -- already tells the customer to tap Track, so only notify for a later, separate start.
  if NEW.en_route_at is not null and OLD.en_route_at is null and OLD.status = NEW.status then
    insert into notifications (user_id, title, body, type, job_id)
    values (NEW.consumer_id, 'On the way 🚗', NEW.provider_name || ' is on the way for: ' || NEW.title || '. Tap Track to follow them.', 'info', NEW.id);
  end if;

  if NEW.arrived_at is not null and OLD.arrived_at is null then
    insert into notifications (user_id, title, body, type, job_id)
    values (NEW.consumer_id, 'Provider arrived 📍', NEW.provider_name || ' has arrived for: ' || NEW.title || '.', 'success', NEW.id);
  end if;

  if NEW.arrived_at is not null or NEW.status <> 'active' then
    delete from provider_locations where job_id = NEW.id;
  end if;

  return NEW;
end;
$$;

