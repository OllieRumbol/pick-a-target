using System.Text.RegularExpressions;
using PickATarget.Services.Requests;

namespace PickATarget.Services.Validators;

/// <summary>
/// The input checks in plan section 6. Only an hour that the page shows can reach Picktime.
/// </summary>
public sealed partial class BookingRequestValidator
{
    // Spec section 6.2 rule 2.
    public const int MaxNameLength = 50;

    public const int MaxEmailLength = 254;

    private readonly LondonClock _londonClock;

    public BookingRequestValidator(LondonClock londonClock)
    {
        ArgumentNullException.ThrowIfNull(londonClock);

        _londonClock = londonClock;
    }

    /// <summary>
    /// Returns the first problem, or null when the hour can be sent to Picktime.
    /// </summary>
    public BookingRefusal? Validate(BookingRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (request.Hour is < Club.FirstHour or > Club.LastHour)
        {
            return new BookingRefusal($"The hour must be from {Club.FirstHour} to {Club.LastHour}.");
        }

        // An hour on a day that has gone has started too. It happens when the page stays open past midnight.
        var londonNow = _londonClock.Now();
        var startTime = request.Date.ToDateTime(new TimeOnly(request.Hour, 0));
        if (startTime <= londonNow)
        {
            return new BookingRefusal("The hour has already started.", HasStarted: true);
        }

        var lastDay = DateOnly.FromDateTime(londonNow).AddDays(WeekReader.DaysShown - 1);
        if (request.Date > lastDay)
        {
            return new BookingRefusal("The date must be today or one of the next 7 days.");
        }

        if (!Club.HalfTargets.Any(halfTarget => halfTarget.Name == request.Target))
        {
            return new BookingRefusal("The target must be one of the 8 half-targets, 1a to 4b.");
        }

        if (!IsName(request.FirstName) || !IsName(request.LastName))
        {
            return new BookingRefusal($"The first name and the last name are required, with at most {MaxNameLength} characters each.");
        }

        if (request.Email.Length > MaxEmailLength || !EmailForm().IsMatch(request.Email))
        {
            return new BookingRefusal($"The email must have the form name@domain.ending, with no spaces and at most {MaxEmailLength} characters.");
        }

        return null;
    }

    private static bool IsName(string name)
    {
        return !string.IsNullOrWhiteSpace(name) && name.Length <= MaxNameLength;
    }

    // \z and not $, because $ also matches before a line break at the end.
    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+\z", RegexOptions.CultureInvariant)]
    private static partial Regex EmailForm();
}
